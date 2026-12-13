import * as React from "react";
import type { IBoardCloud } from "../app-types";
import type { BoardStateDoc } from "../model";
import { mergeSnapshots } from "../merge";
import {
  clearPendingSave,
  readPendingSave,
  writePendingSave,
} from "../pending-save";
import { shouldSkipCloudSave } from "../save-guard";
import { withTimeout } from "../with-timeout";
import type { BoardApi, BoardState } from "./board-types";

type ICloudStatus = "idle" | "loading" | "ready" | "saving" | "error";

type ICloudContext = {
  api: BoardApi;
  cloud?: IBoardCloud;
  docId?: string;
};

type ICloudRuntime = {
  stateRef: React.RefObject<BoardState>;
  cloudRev: React.RefObject<number>;
  conflictRef: React.RefObject<boolean>;
  conflictAttempts: React.RefObject<number>;
  retryTimer: React.RefObject<number | null>;
  retryDelay: React.RefObject<number>;
  retrySaveRef: React.RefObject<() => void>;
  cloudReady: React.RefObject<boolean>;
  lastCloudSave: React.RefObject<string>;
  saveInFlight: React.RefObject<boolean>;
  saveAbort: React.RefObject<AbortController | null>;
  disposed: React.RefObject<boolean>;
  pendingSave: React.RefObject<IPendingCloudSave | null>;
  onSavedRef: React.RefObject<((serialized: string) => void) | undefined>;
  setCloudStatus: React.Dispatch<React.SetStateAction<ICloudStatus>>;
  setCloudConflict: React.Dispatch<React.SetStateAction<boolean>>;
  setCloudLoaded: React.Dispatch<React.SetStateAction<boolean>>;
};

type IPendingCloudSave = {
  snapshot: BoardStateDoc;
  serialized: string;
};

type ICloudSyncArgs = {
  api: BoardApi;
  cloud?: IBoardCloud;
  docId?: string;
  state: BoardState;
  stateRef: React.RefObject<BoardState>;
  onSaved?: (serialized: string) => void;
};

type ICloudRuntimeArgs = {
  stateRef: React.RefObject<BoardState>;
  onSavedRef: React.RefObject<((serialized: string) => void) | undefined>;
  setCloudStatus: React.Dispatch<React.SetStateAction<ICloudStatus>>;
  setCloudConflict: React.Dispatch<React.SetStateAction<boolean>>;
  setCloudLoaded: React.Dispatch<React.SetStateAction<boolean>>;
};

const timestamp = () => Date.now();

const clearSaveRetry = (runtime: ICloudRuntime) => {
  if (runtime.retryTimer.current !== null) {
    window.clearTimeout(runtime.retryTimer.current);
    runtime.retryTimer.current = null;
  }
};

const scheduleSaveRetry = (runtime: ICloudRuntime, context: ICloudContext) => {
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

const isConflict = (reason: unknown) =>
  reason instanceof Error && reason.message.includes("(409)");

const setCloudReady = (runtime: ICloudRuntime, value: boolean) => {
  runtime.cloudReady.current = value;
};

const activateCloud = (runtime: ICloudRuntime) => {
  runtime.disposed.current = false;
};

const disposeCloud = (runtime: ICloudRuntime) => {
  runtime.disposed.current = true;
  clearSaveRetry(runtime);
  runtime.saveAbort.current?.abort();
};

const resetCloudConflict = (runtime: ICloudRuntime) => {
  runtime.conflictRef.current = false;
};

const setRetrySave = (runtime: ICloudRuntime, retrySave: () => void) => {
  runtime.retrySaveRef.current = retrySave;
};

const shouldFlush = (runtime: ICloudRuntime, context: ICloudContext) =>
  !runtime.disposed.current &&
  !runtime.conflictRef.current &&
  Boolean(context.cloud) &&
  Boolean(context.docId) &&
  !runtime.saveInFlight.current;

const drainPending = (runtime: ICloudRuntime, context: ICloudContext) => {
  if (runtime.disposed.current) return;
  if (!runtime.pendingSave.current) return;
  void flushCloudSave(runtime, context);
};

const recoverConflict = async (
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

const persistPending = (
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

const handleSaveError = async (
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

const flushCloudSave = async (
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

const retryCloudSave = (runtime: ICloudRuntime, context: ICloudContext) => {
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

const restoreCloudSnapshot = (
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

function useCloudRuntime({
  stateRef,
  onSavedRef,
  setCloudStatus,
  setCloudConflict,
  setCloudLoaded,
}: ICloudRuntimeArgs) {
  const cloudRev = React.useRef(0);
  const conflictRef = React.useRef(false);
  const conflictAttempts = React.useRef(0);
  const retryTimer = React.useRef<number | null>(null);
  const retryDelay = React.useRef(2_000);
  const retrySaveRef = React.useRef<() => void>(() => {});
  const cloudReady = React.useRef(false);
  const lastCloudSave = React.useRef("");
  const saveInFlight = React.useRef(false);
  const saveAbort = React.useRef<AbortController | null>(null);
  const disposed = React.useRef(false);
  const pendingSave = React.useRef<IPendingCloudSave | null>(null);
  return React.useMemo<ICloudRuntime>(
    () => ({
      stateRef,
      cloudRev,
      conflictRef,
      conflictAttempts,
      retryTimer,
      retryDelay,
      retrySaveRef,
      cloudReady,
      lastCloudSave,
      saveInFlight,
      saveAbort,
      disposed,
      pendingSave,
      onSavedRef,
      setCloudStatus,
      setCloudConflict,
      setCloudLoaded,
    }),
    [stateRef, onSavedRef, setCloudStatus, setCloudConflict, setCloudLoaded],
  );
}

const useCloudLoad = (
  runtime: ICloudRuntime,
  context: ICloudContext,
  attempt: number,
) => {
  React.useEffect(() => {
    const request = attempt;
    if (!context.cloud || !context.docId) {
      setCloudReady(runtime, true);
      return;
    }
    let canceled = false;
    setCloudReady(runtime, false);
    void withTimeout(context.cloud.load(context.docId), 20_000)
      .then(snapshot => {
        if (canceled || request !== attempt) return;
        restoreCloudSnapshot(runtime, context, snapshot);
      })
      .catch(() => {
        if (!canceled && request === attempt) runtime.setCloudStatus("error");
      });
    return () => {
      canceled = true;
    };
  }, [runtime, context, attempt]);
};

const useCloudAutosave = (
  runtime: ICloudRuntime,
  context: ICloudContext,
  state: BoardState,
) => {
  React.useEffect(() => {
    if (
      !context.cloud ||
      !context.docId ||
      !runtime.cloudReady.current ||
      runtime.conflictRef.current
    ) {
      return;
    }
    const snapshot = { doc: state.doc, positions: state.positions };
    const serialized = JSON.stringify(snapshot);
    if (
      shouldSkipCloudSave(
        serialized,
        runtime.lastCloudSave.current,
        runtime.saveInFlight.current,
        Boolean(runtime.pendingSave.current),
      )
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      runtime.pendingSave.current = { snapshot, serialized };
      void flushCloudSave(runtime, context);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [runtime, context, state.doc, state.positions]);
};

const usePendingSaveWrite = (
  runtime: ICloudRuntime,
  context: ICloudContext,
  state: BoardState,
) => {
  React.useEffect(() => {
    if (!context.cloud || !context.docId || !runtime.cloudReady.current) return;
    const docId = context.docId;
    const snapshot = { doc: state.doc, positions: state.positions };
    const serialized = JSON.stringify(snapshot);
    if (serialized === runtime.lastCloudSave.current) {
      clearPendingSave(docId);
      return;
    }
    const baseText = runtime.lastCloudSave.current;
    if (!baseText) return;
    const timer = window.setTimeout(() => {
      try {
        writePendingSave(docId, {
          base: JSON.parse(baseText) as BoardStateDoc,
          local: snapshot,
          baseRev: runtime.cloudRev.current,
          savedAt: timestamp(),
        });
      } catch {
        // Keep the in-memory queue if storage is unavailable.
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [runtime, context, state.doc, state.positions]);
};

const useCloudRecovery = (runtime: ICloudRuntime) => {
  React.useEffect(() => {
    const onOnline = () => runtime.retrySaveRef.current();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        runtime.retrySaveRef.current();
      }
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [runtime]);
};

const useCloudLoadRetry = (
  runtime: ICloudRuntime,
  setCloudStatus: React.Dispatch<React.SetStateAction<ICloudStatus>>,
  setCloudAttempt: React.Dispatch<React.SetStateAction<number>>,
) => {
  React.useEffect(() => {
    const retryLoad = () => {
      if (runtime.cloudReady.current) return;
      setCloudStatus("loading");
      setCloudAttempt(value => value + 1);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") retryLoad();
    };
    window.addEventListener("online", retryLoad);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", retryLoad);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [runtime, setCloudStatus, setCloudAttempt]);
};

const useCloudCleanup = (runtime: ICloudRuntime) => {
  React.useEffect(() => {
    activateCloud(runtime);
    return () => {
      disposeCloud(runtime);
    };
  }, [runtime]);
};

function useCloudActions(
  runtime: ICloudRuntime,
  context: ICloudContext,
  setCloudStatus: React.Dispatch<React.SetStateAction<ICloudStatus>>,
  setCloudConflict: React.Dispatch<React.SetStateAction<boolean>>,
  setCloudAttempt: React.Dispatch<React.SetStateAction<number>>,
) {
  const retrySave = () => {
    retryCloudSave(runtime, context);
  };
  const retryLoad = () => {
    setCloudStatus("loading");
    setCloudConflict(false);
    resetCloudConflict(runtime);
    setCloudAttempt(value => value + 1);
  };
  React.useEffect(() => {
    setRetrySave(runtime, retrySave);
  });
  return { retrySave, retryLoad };
}

export function useCloudSync(props: ICloudSyncArgs) {
  const { api, cloud, docId, state, stateRef, onSaved } = props;
  const [cloudStatus, setCloudStatus] = React.useState<ICloudStatus>(
    cloud && docId ? "loading" : "idle",
  );
  const [cloudLoaded, setCloudLoaded] = React.useState(!cloud || !docId);
  const [cloudAttempt, setCloudAttempt] = React.useState(0);
  const [cloudConflict, setCloudConflict] = React.useState(false);
  const onSavedRef = React.useRef(onSaved);
  React.useEffect(() => {
    onSavedRef.current = onSaved;
  });
  const context = React.useMemo(
    () => ({ api, cloud, docId }),
    [api, cloud, docId],
  );
  const runtime = useCloudRuntime({
    stateRef,
    onSavedRef,
    setCloudStatus,
    setCloudConflict,
    setCloudLoaded,
  });
  useCloudLoad(runtime, context, cloudAttempt);
  useCloudAutosave(runtime, context, state);
  usePendingSaveWrite(runtime, context, state);
  const actions = useCloudActions(
    runtime,
    context,
    setCloudStatus,
    setCloudConflict,
    setCloudAttempt,
  );
  useCloudRecovery(runtime);
  useCloudLoadRetry(runtime, setCloudStatus, setCloudAttempt);
  useCloudCleanup(runtime);
  return {
    cloudStatus,
    cloudLoaded,
    cloudConflict,
    retrySave: actions.retrySave,
    retryLoad: actions.retryLoad,
    cloudReady: runtime.cloudReady,
    lastCloudSave: runtime.lastCloudSave,
    cloudRev: runtime.cloudRev,
  };
}
