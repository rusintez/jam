import * as React from "react";
import { usePart } from "@ui-sdk/react/primitive";
import type { IShellTransport } from "../transport/types";
import { AuthScreen } from "./AuthScreen";
import { ShellLayout } from "./ShellLayout";
import { ThemeProvider } from "./theme";
import { useShellController } from "./use-shell-controller";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "../styles/shell.css";

export type IShellAppProps = {
  transport?: IShellTransport;
};

export function ShellApp({ transport: provided }: IShellAppProps = {}) {
  const controller = useShellController(provided);
  return usePart(
    controller.handle,
    "root",
    {},
    {
      className: "shell-root",
      children: current => (
        <ThemeProvider>
          {current.signedOut ? (
            <AuthScreen transport={controller.transport} />
          ) : (
            <ShellLayout
              state={current}
              api={controller.api}
              transport={controller.transport}
              onSend={controller.onSend}
              onCancelRun={controller.onCancelRun}
              onInvite={controller.onInvite}
              onSignOut={controller.onSignOut}
              onCreateThread={controller.onCreateThread}
              onCreateSandbox={controller.onCreateSandbox}
              onLinkSandbox={controller.onLinkSandbox}
            />
          )}
        </ThemeProvider>
      ),
    },
    "div",
  );
}
