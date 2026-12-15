import type { BoardStateDoc } from "../../model";
import { mergeSnapshots } from "../../merge";
import {
  clearPendingSave,
  readPendingSave,
  writePendingSave,
} from "../../pending-save";
import { withTimeout } from "../../with-timeout";
import type { ICloudContext, ICloudRuntime } from "./types";
import { applyCloudAction, type ICloudAction } from "./reducer";

export const timestamp = () => Date.now();

const apply = (runtime: ICloudRuntime, action: ICloudAction) => {
  applyCloudAction(runtime.state, action);
};

export { createCloudState } from "./reducer";
export type { ICloudAction } from "./reducer";

export const clearSaveRetry = (runtime: ICloudRuntime) => {
  if (runtime.state.retryTimer !== null) {
    window.clearTimeout(runtime.state.retryTimer);
    apply(runtime, { type: "retry-cleared" });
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
  const timer = window.setTimeout(() => {
    apply(runtime, { type: "retry-cleared" });
    runtime.state.retrySave();
  }, delay);
  apply(runtime, { type: "retry-scheduled", timer });
};

export const isConflict = (reason: unknown) =>
  reason instanceof Error && reason.message.includes("(409)");

export const setCloudReady = (runtime: ICloudRuntime, value: boolean) => {
  apply(runtime, { type: "set-ready", ready: value });
};

export const activateCloud = (runtime: ICloudRuntime) => {
  apply(runtime, { type: "activate" });
};

export const disposeCloud = (runtime: ICloudRuntime) => {
  apply(runtime, { type: "dispose" });
  clearSaveRetry(runtime);
  runtime.state.saveAbort?.abort();
};

export const resetCloudConflict = (runtime: ICloudRuntime) => {
  apply(runtime, { type: "reset-conflict" });
};

export const setRetrySave = (runtime: ICloudRuntime, retrySave: () => void) => {
  apply(runtime, { type: "set-retry-save", retrySave });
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
  apply(runtime, { type: "conflict-attempt" });
  try {
    const base = JSON.parse(baseText) as BoardStateDoc;
    const latest = await withTimeout(context.cloud.load(context.docId), 20_000);
    const current = runtime.stateRef.current;
    const merged = mergeSnapshots(
      base,
      { doc: current.doc, positions: current.positions },
      { doc: latest.doc, positions: latest.positions },
    );
    const serialized = JSON.stringify({
      doc: latest.doc,
      positions: latest.positions,
    });
    const snapshot = { doc: merged.doc, positions: merged.positions };
    context.api.replaceSnapshot(snapshot, true);
    apply(runtime, {
      type: "conflict-recovered",
      rev: latest.rev ?? 0,
      lastCloudSave: serialized,
      pending: {
        snapshot,
        serialized: JSON.stringify(snapshot),
      },
    });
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
    apply(runtime, { type: "conflict-detected" });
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
  runtime.setCloudStatus("saving");
  const controller = new AbortController();
  apply(runtime, { type: "save-started", abort: controller });
  const timer = window.setTimeout(() => controller.abort(), 20_000);
  try {
    const rev = await cloud.save(
      docId,
      pending.snapshot,
      controller.signal,
      runtime.state.cloudRev,
    );
    clearSaveRetry(runtime);
    apply(runtime, {
      type: "save-succeeded",
      rev,
      serialized: pending.serialized,
    });
    clearPendingSave(docId);
    runtime.setCloudStatus("ready");
    runtime.onSavedRef.current?.(pending.serialized);
  } catch (reason) {
    await handleSaveError(runtime, context, reason);
  } finally {
    window.clearTimeout(timer);
    apply(runtime, { type: "save-settled", abort: controller });
    drainPending(runtime, context);
  }
};

export const retryCloudSave = (
  runtime: ICloudRuntime,
  context: ICloudContext,
) => {
  if (!context.cloud || !context.docId || runtime.state.conflict) return;
  const snapshot = {
    doc: runtime.stateRef.current.doc,
    positions: runtime.stateRef.current.positions,
  };
  apply(runtime, {
    type: "retry-queued",
    pending: { snapshot, serialized: JSON.stringify(snapshot) },
  });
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
  clearSaveRetry(runtime);
  runtime.setCloudConflict(false);
  context.api.replaceSnapshot(restoredSnapshot, true);
  const equalsRemote =
    JSON.stringify(restoredSnapshot) === JSON.stringify(remote);
  if (equalsRemote) {
    if (context.docId) clearPendingSave(context.docId);
  }
  apply(runtime, {
    type: "snapshot-restored",
    rev: snapshot.rev ?? 0,
    lastCloudSave: JSON.stringify(remote),
    pendingSave: equalsRemote
      ? null
      : {
          snapshot: restoredSnapshot,
          serialized: JSON.stringify(restoredSnapshot),
        },
  });
  runtime.setCloudLoaded(true);
  runtime.setCloudStatus("ready");
};
