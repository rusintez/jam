import * as React from "react";
import { usePart } from "@ui-sdk/react/primitive";
import type { IShellTransport } from "../transport/types";
import { ShellLayout } from "./ShellLayout";
import { ThemeProvider } from "./theme";
import { useShellController } from "./use-shell-controller";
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
  const controller = useShellController(provided, demo);
  return usePart(
    controller.handle,
    "root",
    {},
    {
      className: "shell-root",
      children: current => (
        <ThemeProvider>
          <ShellLayout
            state={current}
            api={controller.api}
            demo={demo}
            demoMode={controller.demoMode}
            onSelectDemo={controller.setDemoMode}
            onSend={controller.onSend}
            onCancelRun={controller.onCancelRun}
            onInvite={controller.onInvite}
            onCreateThread={controller.onCreateThread}
            onCreateSandbox={controller.onCreateSandbox}
            onLinkSandbox={controller.onLinkSandbox}
          />
        </ThemeProvider>
      ),
    },
    "div",
  );
}
