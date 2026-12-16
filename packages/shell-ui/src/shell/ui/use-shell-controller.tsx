import * as React from "react";
import { usePrimitive } from "@ui-sdk/react/primitive";
import { shell } from "../shell";
import { createFixtureTransport } from "../transport/fixture";
import type { IShellTransport } from "../transport/types";
import {
  useBootstrapShell,
  useShellUiEffects,
  useThreadSnapshot,
  useWorkspaceEvents,
  useWorkspaceHome,
} from "./use-shell-data";
import {
  useDemoMode,
  useShellCancelRun,
  useShellCreateSandbox,
  useShellCreateThread,
  useShellInvite,
  useShellLinkSandbox,
  useShellSend,
} from "./use-shell-actions";

export const useShellController = (
  provided?: IShellTransport,
  demo = false,
) => {
  const handle = usePrimitive(shell, {});
  const api = handle.api;
  const viewState = handle.state;
  const transport = React.useMemo<IShellTransport>(
    () => provided ?? createFixtureTransport(),
    [provided],
  );
  const { demoMode, setDemoMode } = useDemoMode(transport, demo);
  useShellUiEffects(viewState.sidebarWidth, viewState.contextWidth);
  useBootstrapShell(transport, demo, demoMode, api);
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
  const onCreateThread = useShellCreateThread(transport, api, handle);
  const onCreateSandbox = useShellCreateSandbox(transport, api, handle);
  const onLinkSandbox = useShellLinkSandbox(transport, api, handle);
  return {
    handle,
    api,
    transport,
    demoMode,
    setDemoMode,
    onSend,
    onCancelRun,
    onInvite,
    onCreateThread,
    onCreateSandbox,
    onLinkSandbox,
  };
};
