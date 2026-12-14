import type { BoardStateDoc } from "../../model";
import { mergeSnapshots } from "../../merge";
import {
  clearPendingSave,
  readPendingSave,
  writePendingSave,
} from "../../pending-save";
import { withTimeout } from "../../with-timeout";
import type { ICloudContext, ICloudRuntime } from "./types";

export const timestamp = () => Date.now();

export const clearSaveRetry = (runtime: ICloudRuntime) => {
  if (runtime.retryTimer.current !== null) {
    window.clearTimeout(runtime.retryTimer.current);
    runtime.retryTimer.current = null;
  }
};

export const scheduleSaveRetry = (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  if (
    runtime.disposed.current ||
    runtime.conflictRef.current ||
    !context.cloud ||
    !context.docId
  ) {
    return;
  }
  clearSaveRetry(runtime);
  const delay = runtime.retryDelay.current;
  runtime.retryDelay.current = Math.min(delay * 2, 30_000);
  runtime.retryTimer.current = window.setTimeout(() => {
    runtime.retryTimer.current = null;
    runtime.retrySaveRef.current();
  }, delay);
};

export const isConflict = (reason: unknown) =>
  reason instanceof Error && reason.message.includes("(409)");

export const setCloudReady = (runtime: ICloudRuntime, value: boolean) => {
  runtime.cloudReady.current = value;
};

export const activateCloud = (runtime: ICloudRuntime) => {
  runtime.disposed.current = false;
};

export const disposeCloud = (runtime: ICloudRuntime) => {
  runtime.disposed.current = true;
  clearSaveRetry(runtime);
  runtime.saveAbort.current?.abort();
};

export const resetCloudConflict = (runtime: ICloudRuntime) => {
  runtime.conflictRef.current = false;
};

export const setRetrySave = (runtime: ICloudRuntime, retrySave: () => void) => {
  runtime.retrySaveRef.current = retrySave;
};

export const shouldFlush = (runtime: ICloudRuntime, context: ICloudContext) =>
  !runtime.disposed.current &&
  !runtime.conflictRef.current &&
  Boolean(context.cloud) &&
  Boolean(context.docId) &&
  !runtime.saveInFlight.current;

export const drainPending = (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  if (runtime.disposed.current) return;
  if (!runtime.pendingSave.current) return;
  void flushCloudSave(runtime, context);
};

export const recoverConflict = async (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  const baseText = runtime.lastCloudSave.current;
  if (
    !context.cloud ||
    !context.docId ||
    !baseText ||
    runtime.conflictAttempts.current >= 1
  ) {
    return false;
  }
  runtime.conflictAttempts.current += 1;
  try {
    const base = JSON.parse(baseText) as BoardStateDoc;
    const latest = await withTimeout(context.cloud.load(context.docId), 20_000);
    const current = runtime.stateRef.current;
    const merged = mergeSnapshots(
      base,
      { doc: current.doc, positions: current.positions },
      { doc: latest.doc, positions: latest.positions },
    );
    runtime.cloudRev.current = latest.rev ?? 0;
    runtime.lastCloudSave.current = JSON.stringify({
      doc: latest.doc,
      positions: latest.positions,
    });
    const snapshot = { doc: merged.doc, positions: merged.positions };
    context.api.replaceSnapshot(snapshot, true);
    runtime.pendingSave.current = {
      snapshot,
      serialized: JSON.stringify(snapshot),
    };
    runtime.conflictRef.current = false;
    runtime.setCloudConflict(false);
    runtime.setCloudStatus("saving");
    return true;
  } catch {
    return false;
  }
};

export const persistPending = (
  runtime: ICloudRuntime,
  context: ICloudContext,
  snapshot: BoardStateDoc,
) => {
  const baseText = runtime.lastCloudSave.current;
  if (!context.docId || !baseText) return;
  try {
    writePendingSave(context.docId, {
      base: JSON.parse(baseText) as BoardStateDoc,
      local: snapshot,
      baseRev: runtime.cloudRev.current,
      savedAt: timestamp(),
    });
  } catch {
    // Keep the in-memory queue if storage is unavailable.
  }
};

export const handleSaveError = async (
  runtime: ICloudRuntime,
  context: ICloudContext,
  reason: unknown,
) => {
  const latestState = runtime.stateRef.current;
  persistPending(runtime, context, {
    doc: latestState.doc,
    positions: latestState.positions,
  });
  if (isConflict(reason) && (await recoverConflict(runtime, context))) return;
  if (isConflict(reason)) {
    runtime.conflictRef.current = true;
    runtime.setCloudConflict(true);
    clearSaveRetry(runtime);
  } else {
    scheduleSaveRetry(runtime, context);
  }
  runtime.setCloudStatus("error");
};

export const flushCloudSave = async (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  if (!shouldFlush(runtime, context)) return;
  const cloud = context.cloud;
  const docId = context.docId;
  if (!cloud || !docId) return;
  const pending = runtime.pendingSave.current;
  if (!pending) return;
  runtime.pendingSave.current = null;
  runtime.saveInFlight.current = true;
  runtime.setCloudStatus("saving");
  const controller = new AbortController();
  runtime.saveAbort.current = controller;
  const timer = window.setTimeout(() => controller.abort(), 20_000);
  try {
    const rev = await cloud.save(
      docId,
      pending.snapshot,
      controller.signal,
      runtime.cloudRev.current,
    );
    runtime.cloudRev.current = rev;
    runtime.conflictAttempts.current = 0;
    clearSaveRetry(runtime);
    runtime.retryDelay.current = 2_000;
    clearPendingSave(docId);
    runtime.lastCloudSave.current = pending.serialized;
    runtime.setCloudStatus("ready");
    runtime.onSavedRef.current?.(pending.serialized);
  } catch (reason) {
    await handleSaveError(runtime, context, reason);
  } finally {
    window.clearTimeout(timer);
    if (runtime.saveAbort.current === controller)
      runtime.saveAbort.current = null;
    runtime.saveInFlight.current = false;
    drainPending(runtime, context);
  }
};

export const retryCloudSave = (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  if (!context.cloud || !context.docId || runtime.conflictRef.current) return;
  runtime.retryDelay.current = 2_000;
  const snapshot = {
    doc: runtime.stateRef.current.doc,
    positions: runtime.stateRef.current.positions,
  };
  runtime.pendingSave.current = {
    snapshot,
    serialized: JSON.stringify(snapshot),
  };
  void flushCloudSave(runtime, context);
};

export const restoreCloudSnapshot = (
  runtime: ICloudRuntime,
  context: ICloudContext,
  snapshot: BoardStateDoc & { rev?: number },
) => {
  const remote = { doc: snapshot.doc, positions: snapshot.positions };
  const pending = context.docId ? readPendingSave(context.docId) : null;
  const restored = pending
    ? mergeSnapshots(pending.base, pending.local, remote)
    : remote;
  const restoredSnapshot = {
    doc: restored.doc,
    positions: restored.positions,
  };
  runtime.cloudRev.current = snapshot.rev ?? 0;
  runtime.conflictRef.current = false;
  runtime.conflictAttempts.current = 0;
  clearSaveRetry(runtime);
  runtime.retryDelay.current = 2_000;
  runtime.setCloudConflict(false);
  context.api.replaceSnapshot(restoredSnapshot, true);
  runtime.lastCloudSave.current = JSON.stringify(remote);
  if (JSON.stringify(restoredSnapshot) === JSON.stringify(remote)) {
    if (context.docId) clearPendingSave(context.docId);
  } else {
    runtime.pendingSave.current = {
      snapshot: restoredSnapshot,
      serialized: JSON.stringify(restoredSnapshot),
    };
  }
  runtime.cloudReady.current = true;
  runtime.setCloudLoaded(true);
  runtime.setCloudStatus("ready");
};
