import * as React from "react";
import type { BoardStateDoc } from "../model";
import type { BoardState } from "./board-types";
import { clearPendingSave, writePendingSave } from "../pending-save";
import { shouldSkipCloudSave } from "../save-guard";
import { withTimeout } from "../with-timeout";
import {
  activateCloud,
  disposeCloud,
  flushCloudSave,
  resetCloudConflict,
  restoreCloudSnapshot,
  retryCloudSave,
  setCloudReady,
  setRetrySave,
  timestamp,
} from "./cloud-sync-engine";
import type {
  ICloudContext,
  ICloudRuntime,
  ICloudRuntimeArgs,
  ICloudStatus,
  ICloudSyncArgs,
  IPendingCloudSave,
} from "./cloud-sync-types";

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
