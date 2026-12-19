import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { shell } from "../shell";
import type { IShellTransport } from "../transport/types";

export type IShellViewState = StateOf<typeof shell, "root">;
export type IShellViewApi = TypesOf<typeof shell>["api"];

export type IShellViewContext = {
  state: IShellViewState;
  api: IShellViewApi;
  transport: IShellTransport;
  onSend: (text?: string) => void;
  onCancelRun?: (threadId: string, runId: string) => void;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
  onLinkSandbox: (sandboxId: string) => Promise<string | null>;
};

export const ShellViewContext = React.createContext<IShellViewContext | null>(
  null,
);

export const useShellView = () => {
  const value = React.useContext(ShellViewContext);
  if (!value) throw new Error("Shell view context is missing");
  return value;
};
