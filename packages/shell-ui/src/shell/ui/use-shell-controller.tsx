import * as React from "react";
import { usePrimitive } from "@ui-sdk/react/primitive";
import { useNavigate } from "react-router-dom";
import { shell } from "../shell";
import type { IShellTransport } from "../transport/types";
import {
  useMeEvents,
  useBootstrapShell,
  useShellUiEffects,
  useShellViewport,
  useThreadSnapshot,
  useAccountEvents,
  useAccountHome,
} from "./use-shell-data";
import { createHttpTransport } from "../transport/http";
import {
  useShellCancelRun,
  useShellCreateSandbox,
  useShellCreateThread,
  useShellCreateAccount,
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
  useShellUiEffects(viewState);
  useShellViewport();
  useBootstrapShell(transport, api);
  useMeEvents(transport, api);
  useAccountHome(
    transport,
    api,
    viewState.activeAccountId,
    viewState.home?.workspace.id ?? null,
  );
  useAccountEvents(transport, api, viewState.activeAccountId);
  useThreadSnapshot(transport, api, viewState);
  const onSend = useShellSend(transport, api, handle);
  const onCancelRun = useShellCancelRun(transport, api);
  const onInvite = useShellInvite(transport, api, handle);
  const onCreateThread = useShellCreateThread(transport, api, handle, path =>
    navigate(path),
  );
  const onCreateAccount = useShellCreateAccount(transport, api, path =>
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
    onCreateAccount,
    onCreateSandbox,
    onLinkSandbox,
  };
};
