import type { BoardStateDoc } from "../../model";
import { mergeSnapshots } from "../../merge";
import {
  clearPendingSave,
  readPendingSave,
  writePendingSave,
} from "../../pending-save";
import { withTimeout } from "../../with-timeout";
import type { ICloudContext, ICloudRuntime, ICloudState } from "./types";

export const timestamp = () => Date.now();

export const createCloudState = (): ICloudState => ({
  cloudRev: 0,
  conflict: false,
  conflictAttempts: 0,
  retryTimer: null,
  retryDelay: 2_000,
  retrySave: () => undefined,
  ready: false,
  lastCloudSave: "",
  saveInFlight: false,
  saveAbort: null,
  disposed: false,
  pendingSave: null,
});

export const clearSaveRetry = (runtime: ICloudRuntime) => {
  if (runtime.state.retryTimer !== null) {
    window.clearTimeout(runtime.state.retryTimer);
    runtime.state.retryTimer = null;
  }
};

export const scheduleSaveRetry = (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  if (
    runtime.state.disposed ||
    runtime.state.conflict ||
    !context.cloud ||
    !context.docId
  ) {
    return;
  }
  clearSaveRetry(runtime);
  const delay = runtime.state.retryDelay;
  runtime.state.retryDelay = Math.min(delay * 2, 30_000);
  runtime.state.retryTimer = window.setTimeout(() => {
    runtime.state.retryTimer = null;
    runtime.state.retrySave();
  }, delay);
};

export const isConflict = (reason: unknown) =>
  reason instanceof Error && reason.message.includes("(409)");

export const setCloudReady = (runtime: ICloudRuntime, value: boolean) => {
  runtime.state.ready = value;
};

export const activateCloud = (runtime: ICloudRuntime) => {
  runtime.state.disposed = false;
};

export const disposeCloud = (runtime: ICloudRuntime) => {
  runtime.state.disposed = true;
  clearSaveRetry(runtime);
  runtime.state.saveAbort?.abort();
};

export const resetCloudConflict = (runtime: ICloudRuntime) => {
  runtime.state.conflict = false;
};

export const setRetrySave = (runtime: ICloudRuntime, retrySave: () => void) => {
  runtime.state.retrySave = retrySave;
};

export const shouldFlush = (runtime: ICloudRuntime, context: ICloudContext) =>
  !runtime.state.disposed &&
  !runtime.state.conflict &&
  Boolean(context.cloud) &&
  Boolean(context.docId) &&
  !runtime.state.saveInFlight;

export const drainPending = (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  if (runtime.state.disposed) return;
  if (!runtime.state.pendingSave) return;
  void flushCloudSave(runtime, context);
};

export const recoverConflict = async (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  const baseText = runtime.state.lastCloudSave;
  if (
    !context.cloud ||
    !context.docId ||
    !baseText ||
    runtime.state.conflictAttempts >= 1
  ) {
    return false;
  }
  runtime.state.conflictAttempts += 1;
  try {
    const base = JSON.parse(baseText) as BoardStateDoc;
    const latest = await withTimeout(context.cloud.load(context.docId), 20_000);
    const current = runtime.stateRef.current;
    const merged = mergeSnapshots(
      base,
      { doc: current.doc, positions: current.positions },
      { doc: latest.doc, positions: latest.positions },
    );
    runtime.state.cloudRev = latest.rev ?? 0;
    runtime.state.lastCloudSave = JSON.stringify({
      doc: latest.doc,
      positions: latest.positions,
    });
    const snapshot = { doc: merged.doc, positions: merged.positions };
    context.api.replaceSnapshot(snapshot, true);
    runtime.state.pendingSave = {
      snapshot,
      serialized: JSON.stringify(snapshot),
    };
    runtime.state.conflict = false;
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
  const baseText = runtime.state.lastCloudSave;
  if (!context.docId || !baseText) return;
  try {
    writePendingSave(context.docId, {
      base: JSON.parse(baseText) as BoardStateDoc,
      local: snapshot,
      baseRev: runtime.state.cloudRev,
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
    runtime.state.conflict = true;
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
  const pending = runtime.state.pendingSave;
  if (!pending) return;
  runtime.state.pendingSave = null;
  runtime.state.saveInFlight = true;
  runtime.setCloudStatus("saving");
  const controller = new AbortController();
  runtime.state.saveAbort = controller;
  const timer = window.setTimeout(() => controller.abort(), 20_000);
  try {
    const rev = await cloud.save(
      docId,
      pending.snapshot,
      controller.signal,
      runtime.state.cloudRev,
    );
    runtime.state.cloudRev = rev;
    runtime.state.conflictAttempts = 0;
    clearSaveRetry(runtime);
    runtime.state.retryDelay = 2_000;
    clearPendingSave(docId);
    runtime.state.lastCloudSave = pending.serialized;
    runtime.setCloudStatus("ready");
    runtime.onSavedRef.current?.(pending.serialized);
  } catch (reason) {
    await handleSaveError(runtime, context, reason);
  } finally {
    window.clearTimeout(timer);
    if (runtime.state.saveAbort === controller) runtime.state.saveAbort = null;
    runtime.state.saveInFlight = false;
    drainPending(runtime, context);
  }
};

export const retryCloudSave = (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  if (!context.cloud || !context.docId || runtime.state.conflict) return;
  runtime.state.retryDelay = 2_000;
  const snapshot = {
    doc: runtime.stateRef.current.doc,
    positions: runtime.stateRef.current.positions,
  };
  runtime.state.pendingSave = {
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
  runtime.state.cloudRev = snapshot.rev ?? 0;
  runtime.state.conflict = false;
  runtime.state.conflictAttempts = 0;
  clearSaveRetry(runtime);
  runtime.state.retryDelay = 2_000;
  runtime.setCloudConflict(false);
  context.api.replaceSnapshot(restoredSnapshot, true);
  runtime.state.lastCloudSave = JSON.stringify(remote);
  if (JSON.stringify(restoredSnapshot) === JSON.stringify(remote)) {
    if (context.docId) clearPendingSave(context.docId);
  } else {
    runtime.state.pendingSave = {
      snapshot: restoredSnapshot,
      serialized: JSON.stringify(restoredSnapshot),
    };
  }
  runtime.state.ready = true;
  runtime.setCloudLoaded(true);
  runtime.setCloudStatus("ready");
};
