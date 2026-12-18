import * as React from "react";
import { usePrimitive } from "@ui-sdk/react/primitive";
import { useNavigate } from "react-router-dom";
import { shell } from "../shell";
import type { IShellTransport } from "../transport/types";
import {
  useAccountEvents,
  useBootstrapShell,
  useShellUiEffects,
  useShellViewport,
  useThreadSnapshot,
  useWorkspaceEvents,
  useWorkspaceHome,
} from "./use-shell-data";
import { createHttpTransport } from "../transport/http";
import {
  useShellCancelRun,
  useShellCreateSandbox,
  useShellCreateThread,
  useShellCreateWorkspace,
  useShellInvite,
  useShellLinkSandbox,
  useShellSend,
  useShellSignOut,
} from "./use-shell-actions";

export const useShellController = (provided?: IShellTransport) => {
  const handle = usePrimitive(shell, {});
  const api = handle.api;
  const navigate = useNavigate();
  const viewState = handle.state;
  const transport = React.useMemo<IShellTransport>(
    () => provided ?? createHttpTransport(),
    [provided],
  );
  useShellUiEffects(viewState.sidebarWidth, viewState.contextWidth);
  useShellViewport();
  useBootstrapShell(transport, api);
  useAccountEvents(transport, api);
  useWorkspaceHome(
    transport,
    api,
    viewState.activeWorkspaceId,
    viewState.home?.workspace.id ?? null,
  );
  useWorkspaceEvents(transport, api, viewState.activeWorkspaceId);
  useThreadSnapshot(transport, api, viewState.activeThreadId);
  const onSend = useShellSend(transport, api, handle);
  const onCancelRun = useShellCancelRun(transport, api);
  const onInvite = useShellInvite(transport, handle);
  const onCreateThread = useShellCreateThread(transport, api, handle, path =>
    navigate(path),
  );
  const onCreateWorkspace = useShellCreateWorkspace(transport, api, path =>
    navigate(path),
  );
  const onCreateSandbox = useShellCreateSandbox(transport, api, handle);
  const onLinkSandbox = useShellLinkSandbox(transport, api, handle);
  const onSignOut = useShellSignOut(transport, api);
  return {
    handle,
    api,
    transport,
    onSend,
    onCancelRun,
    onInvite,
    onSignOut,
    onCreateThread,
    onCreateWorkspace,
    onCreateSandbox,
    onLinkSandbox,
  };
};
