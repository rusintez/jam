import * as React from "react";
import { usePart, usePrimitive } from "@ui-sdk/react/primitive";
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
  useShellInvite,
  useShellSend,
} from "./use-shell-actions";
import { ShellLayout } from "./ShellLayout";
import { ThemeProvider } from "./theme";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "../styles/shell.css";

export type IShellAppProps = {
  transport?: IShellTransport;
  demo?: boolean;
};

export function ShellApp({
  transport: provided,
  demo = false,
}: IShellAppProps = {}) {
  const handle = usePrimitive(shell, {});
  const api = handle.api;
  const viewState = handle.state;
  const transport = React.useMemo<IShellTransport>(
    () => provided ?? createFixtureTransport(),
    [provided],
  );
  const { demoMode, onToggleDemo } = useDemoMode(transport, demo);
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

  return usePart(
    handle,
    "root",
    {},
    {
      className: "shell-root",
      children: current => (
        <ThemeProvider>
          <ShellLayout
            state={current}
            api={api}
            demo={demo}
            demoMode={demoMode}
            onToggleDemo={onToggleDemo}
            onSend={onSend}
            onCancelRun={onCancelRun}
            onInvite={onInvite}
          />
        </ThemeProvider>
      ),
    },
    "div",
  );
}
