import * as React from "react";
import type {
  ISetupPreferencesPatch,
  IWorkspaceSetup,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";

export type ISetupUpdate = Omit<ISetupPreferencesPatch, "revision">;

export type ISetupLoader = {
  summary: IWorkspaceSetup | null;
  summaryRef: React.RefObject<IWorkspaceSetup | null>;
  loading: boolean;
  error: string;
  refresh: () => Promise<IWorkspaceSetup | null>;
  store: (next: IWorkspaceSetup | null) => void;
};

export type ISetupWriter = {
  busy: boolean;
  update: (patch: ISetupUpdate) => Promise<IWorkspaceSetup | null>;
};

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const useVisibilityRefresh = (
  enabled: boolean,
  refresh: () => Promise<IWorkspaceSetup | null>,
) => {
  React.useEffect(() => {
    if (!enabled) return;
    const onFocus = () => void refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, refresh]);
};

const useRevisionLoadRefresh = (
  enabled: boolean,
  refresh: (revisionKey?: number) => Promise<IWorkspaceSetup | null>,
  revision: number,
  requestSeqRef: React.RefObject<number>,
) => {
  React.useEffect(() => {
    requestSeqRef.current += 1;
    let cancelled = false;
    if (enabled) {
      queueMicrotask(() => {
        if (!cancelled) void refresh(revision);
      });
    }
    return () => {
      cancelled = true;
      requestSeqRef.current += 1;
    };
  }, [enabled, refresh, revision, requestSeqRef]);
};

export const useSetupLoader = (
  transport: IShellTransport,
  workspaceId: string,
  enabled: boolean,
  revision: number,
): ISetupLoader => {
  const [summary, setSummary] = React.useState<IWorkspaceSetup | null>(null);
  const [loading, setLoading] = React.useState(enabled);
  const [error, setError] = React.useState("");
  const summaryRef = React.useRef<IWorkspaceSetup | null>(null);
  const requestSeq = React.useRef(0);
  const store = React.useCallback((next: IWorkspaceSetup | null) => {
    summaryRef.current = next;
    setSummary(next);
  }, []);
  const refresh = React.useCallback(
    async (revisionKey?: number) => {
      void revisionKey;
      if (!enabled || !transport.getWorkspaceSetup) return null;
      const seq = ++requestSeq.current;
      try {
        const next = await transport.getWorkspaceSetup(workspaceId);
        if (seq !== requestSeq.current) return summaryRef.current;
        store(next);
        setError("");
        return next;
      } catch (cause) {
        if (seq === requestSeq.current) {
          setError(errorText(cause, "Could not load workspace setup"));
        }
        return summaryRef.current;
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [enabled, store, transport, workspaceId],
  );
  useRevisionLoadRefresh(enabled, refresh, revision, requestSeq);
  useVisibilityRefresh(enabled, refresh);
  return { summary, summaryRef, loading, error, refresh, store };
};

export const useSetupWriter = (
  transport: IShellTransport,
  workspaceId: string,
  enabled: boolean,
  loaded: ISetupLoader,
): ISetupWriter => {
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);
  const { refresh, store, summaryRef } = loaded;
  const update = React.useCallback(
    async (patch: ISetupUpdate) => {
      if (!enabled || !transport.saveWorkspaceSetup || busyRef.current) {
        return null;
      }
      busyRef.current = true;
      setBusy(true);
      try {
        const next = await transport.saveWorkspaceSetup(workspaceId, {
          revision: summaryRef.current?.revision ?? 0,
          ...patch,
        });
        store(next);
        return next;
      } catch {
        await refresh();
        return null;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [enabled, refresh, store, summaryRef, transport, workspaceId],
  );
  return { busy, update };
};
