import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IOnboarding,
  IOnboardingPatch,
  IOnboardingStep,
} from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import { onboardingPatch } from "../../engine/onboarding";
import { authStatusOf } from "../../transport/http";
import type { IShellTransport } from "../../transport/types";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];
type ISaveChanges = Omit<IOnboardingPatch, "revision">;

export type IOnboardingContextValue = {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  record: IOnboarding | null;
  loading: boolean;
  busy: boolean;
  error: string;
  open: boolean;
  initialStep: IOnboardingStep | null;
  conflictToken: number;
  openOnboarding: (step?: IOnboardingStep) => void;
  closeDialog: () => Promise<void>;
  dismiss: () => Promise<void>;
  save: (changes: ISaveChanges) => Promise<boolean>;
  reload: () => Promise<void>;
};

const OnboardingContext = React.createContext<IOnboardingContextValue | null>(
  null,
);

export const useOnboarding = () => {
  const context = React.useContext(OnboardingContext);
  if (!context) throw new Error("Onboarding context is missing");
  return context;
};

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const useOnboardingFetch = (
  transport: IShellTransport,
  workspaceId: string,
  userKey: string,
  enabled: boolean,
  storeRecord: (next: IOnboarding) => void,
  setLoading: (loading: boolean) => void,
  setError: (message: string) => void,
  setOpen: (open: boolean) => void,
  autoShown: React.RefObject<string>,
) => {
  React.useEffect(() => {
    let alive = true;
    if (!enabled) return;
    void transport.getOnboarding!(workspaceId)
      .then(next => {
        if (!alive) return;
        storeRecord(next);
        setLoading(false);
        const shownKey = `${workspaceId}:${userKey}`;
        if (
          next.autoStart &&
          next.status === "not_started" &&
          autoShown.current !== shownKey
        ) {
          autoShown.current = shownKey;
          setOpen(true);
        }
      })
      .catch(cause => {
        if (!alive) return;
        setError(errorText(cause, "Could not load setup"));
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [
    autoShown,
    enabled,
    setError,
    setLoading,
    setOpen,
    storeRecord,
    transport,
    userKey,
    workspaceId,
  ]);
};

const useOnboardingCallbacks = (
  transport: IShellTransport,
  workspaceId: string,
  storeRecord: (next: IOnboarding) => void,
) => {
  const [conflictToken, setConflictToken] = React.useState(0);
  const loadRecord = React.useCallback(async () => {
    if (!workspaceId || !transport.getOnboarding) return null;
    const next = await transport.getOnboarding(workspaceId);
    storeRecord(next);
    return next;
  }, [storeRecord, transport, workspaceId]);
  const markConflict = React.useCallback(() => {
    setConflictToken(current => current + 1);
  }, []);
  return { loadRecord, markConflict, conflictToken };
};

const useOnboardingLoad = (
  transport: IShellTransport,
  workspaceId: string,
  userKey: string,
) => {
  const enabled = Boolean(workspaceId && userKey && transport.getOnboarding);
  const [record, setRecord] = React.useState<IOnboarding | null>(null);
  const [loading, setLoading] = React.useState(enabled);
  const [error, setError] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const recordRef = React.useRef<IOnboarding | null>(null);
  const autoShown = React.useRef("");
  const storeRecord = React.useCallback((next: IOnboarding) => {
    recordRef.current = next;
    setRecord(next);
  }, []);
  const callbacks = useOnboardingCallbacks(transport, workspaceId, storeRecord);
  useOnboardingFetch(
    transport,
    workspaceId,
    userKey,
    enabled,
    storeRecord,
    setLoading,
    setError,
    setOpen,
    autoShown,
  );
  return {
    record,
    loading,
    error,
    setError,
    open,
    setOpen,
    conflictToken: callbacks.conflictToken,
    markConflict: callbacks.markConflict,
    recordRef,
    storeRecord,
    loadRecord: callbacks.loadRecord,
  };
};

const useOnboardingSave = (
  transport: IShellTransport,
  workspaceId: string,
  recordRef: React.RefObject<IOnboarding | null>,
  storeRecord: (next: IOnboarding) => void,
  loadRecord: () => Promise<IOnboarding | null>,
  setError: (message: string) => void,
  markConflict: () => void,
) => {
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);
  const save = React.useCallback(
    async (changes: ISaveChanges) => {
      const current = recordRef.current;
      if (!current || !transport.saveOnboarding || busyRef.current)
        return false;
      busyRef.current = true;
      setBusy(true);
      setError("");
      try {
        const next = await transport.saveOnboarding(
          workspaceId,
          onboardingPatch(current, changes),
        );
        storeRecord(next);
        return true;
      } catch (cause) {
        if (authStatusOf(cause) === 409) {
          await loadRecord().catch(() => undefined);
          markConflict();
        }
        setError(errorText(cause, "Could not save setup"));
        return false;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [
      loadRecord,
      markConflict,
      recordRef,
      setError,
      storeRecord,
      transport,
      workspaceId,
    ],
  );
  return { busy, save };
};

const useOnboardingDialog = (
  recordRef: React.RefObject<IOnboarding | null>,
  setOpen: (open: boolean) => void,
  setError: (message: string) => void,
  loadRecord: () => Promise<IOnboarding | null>,
  save: (changes: ISaveChanges) => Promise<boolean>,
) => {
  const [initialStep, setInitialStep] = React.useState<IOnboardingStep | null>(
    null,
  );
  const openOnboarding = React.useCallback(
    (step?: IOnboardingStep) => {
      if (!recordRef.current) return;
      setInitialStep(step ?? null);
      setOpen(true);
    },
    [recordRef, setOpen],
  );
  const reload = React.useCallback(async () => {
    setError("");
    try {
      await loadRecord();
    } catch (cause) {
      setError(errorText(cause, "Could not load setup"));
    }
  }, [loadRecord, setError]);
  const dismiss = React.useCallback(async () => {
    if (!recordRef.current) {
      setOpen(false);
      return;
    }
    const ok = await save({
      status: "dismissed",
      step: "welcome",
      skipped: [],
      draft: {},
    });
    if (ok) setOpen(false);
  }, [recordRef, save, setOpen]);
  const closeDialog = React.useCallback(async () => {
    if (recordRef.current?.status === "not_started") {
      await dismiss();
      return;
    }
    setOpen(false);
  }, [dismiss, recordRef, setOpen]);
  return { initialStep, openOnboarding, reload, dismiss, closeDialog };
};

export function OnboardingProvider({
  state,
  api,
  transport,
  children,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  children: React.ReactNode;
}) {
  const workspaceId = state.home?.workspace.id ?? "";
  const userKey = state.me?.user.id ?? "";
  return (
    <OnboardingRuntime
      key={`${workspaceId}:${userKey}`}
      state={state}
      api={api}
      transport={transport}
      workspaceId={workspaceId}
      userKey={userKey}
    >
      {children}
    </OnboardingRuntime>
  );
}

const contextValueOf = (
  state: ShellState,
  api: ShellApi,
  transport: IShellTransport,
  loaded: ReturnType<typeof useOnboardingLoad>,
  saving: ReturnType<typeof useOnboardingSave>,
  dialog: ReturnType<typeof useOnboardingDialog>,
): IOnboardingContextValue => ({
  state,
  api,
  transport,
  record: loaded.record,
  loading: loaded.loading,
  busy: saving.busy,
  error: loaded.error,
  open: loaded.open,
  initialStep: dialog.initialStep,
  conflictToken: loaded.conflictToken,
  openOnboarding: dialog.openOnboarding,
  closeDialog: dialog.closeDialog,
  dismiss: dialog.dismiss,
  save: saving.save,
  reload: dialog.reload,
});

function OnboardingRuntime({
  state,
  api,
  transport,
  workspaceId,
  userKey,
  children,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  workspaceId: string;
  userKey: string;
  children: React.ReactNode;
}) {
  const loaded = useOnboardingLoad(transport, workspaceId, userKey);
  const saving = useOnboardingSave(
    transport,
    workspaceId,
    loaded.recordRef,
    loaded.storeRecord,
    loaded.loadRecord,
    loaded.setError,
    loaded.markConflict,
  );
  const dialog = useOnboardingDialog(
    loaded.recordRef,
    loaded.setOpen,
    loaded.setError,
    loaded.loadRecord,
    saving.save,
  );
  const value = contextValueOf(state, api, transport, loaded, saving, dialog);
  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  );
}
