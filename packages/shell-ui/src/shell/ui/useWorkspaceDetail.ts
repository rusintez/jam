import * as React from "react";
import type {
  IWorkspaceFiles,
  IWorkspaceRuntime,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

const useFilesState = (
  transport: IShellTransport | undefined,
  workspaceId: string,
  sandboxId: string,
) => {
  const [files, setFiles] = React.useState<IWorkspaceFiles | null>(null);
  const [loadingFiles, setLoadingFiles] = React.useState(true);
  const [error, setError] = React.useState("");
  const load = React.useCallback(
    (alive: () => boolean) => {
      transport
        ?.getWorkspaceFiles?.(workspaceId, sandboxId)
        .then(next => {
          if (!alive()) return;
          setFiles(next);
          setError("");
        })
        .catch(nextError => {
          if (alive()) setError(errorText(nextError));
        })
        .finally(() => {
          if (alive()) setLoadingFiles(false);
        });
    },
    [transport, workspaceId, sandboxId],
  );
  const refreshFiles = React.useCallback(() => {
    if (!transport?.getWorkspaceFiles) return;
    setLoadingFiles(true);
    load(() => true);
  }, [load, transport]);
  React.useEffect(() => {
    let alive = true;
    load(() => alive);
    return () => {
      alive = false;
    };
  }, [load]);
  return { files, loadingFiles, error, refreshFiles };
};

const useRuntimeState = (
  transport: IShellTransport | undefined,
  workspaceId: string,
  sandboxId: string,
  onError: (message: string) => void,
) => {
  const [runtime, setRuntime] = React.useState<IWorkspaceRuntime | null>(null);
  React.useEffect(() => {
    let alive = true;
    const load = () =>
      transport
        ?.getWorkspaceRuntime?.(workspaceId, sandboxId)
        .then(next => {
          if (alive) setRuntime(next);
        })
        .catch(nextError => {
          if (alive) onError(errorText(nextError));
        });
    load();
    const timer = setInterval(load, 6000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [transport, workspaceId, sandboxId, onError]);
  return runtime;
};

export const useWorkspaceDetail = (
  transport: IShellTransport | undefined,
  workspaceId: string,
  sandboxId: string,
) => {
  const filesState = useFilesState(transport, workspaceId, sandboxId);
  const runtime = useRuntimeState(
    transport,
    workspaceId,
    sandboxId,
    () => undefined,
  );
  return { ...filesState, runtime };
};
