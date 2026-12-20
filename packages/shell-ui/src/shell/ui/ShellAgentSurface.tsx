import * as React from "react";
import { definePrimitive, type StateOf, type TypesOf } from "@ui-sdk/core";
import { usePart, usePrimitive } from "@ui-sdk/react/primitive";
import { useNavigate } from "react-router-dom";
import { accountDrivePath, accountLibraryPath } from "../engine/routes";
import { shell } from "../shell";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

type IShellNavigationOptions = {
  value?: string;
  onOpenBoard?: (threadId: string, boardId: string) => void;
  onOpenArtifact?: (threadId: string, artifactId: string) => void;
  onOpenLibrary?: () => void;
  onOpenDrive?: () => void;
  onOpenThread?: (threadId: string) => void;
  onCloseStudio?: () => void;
};

const shellNavigation = definePrimitive({
  name: "shell-navigation",
  options: {
    value: "string",
    onOpenBoard: "callback",
    onOpenArtifact: "callback",
    onOpenLibrary: "callback",
    onOpenDrive: "callback",
    onOpenThread: "callback",
    onCloseStudio: "callback",
  },
  state: (options: IShellNavigationOptions) => ({
    value: options.value ?? "",
  }),
  sync: (options: IShellNavigationOptions) => ({
    value: options.value ?? "",
  }),
  agent: {
    actions: [
      "openBoard",
      "openArtifact",
      "openLibrary",
      "openDrive",
      "openThread",
      "closeStudio",
    ],
  },
  api: context => ({
    openBoard: (threadId: string, boardId: string) => {
      if (typeof threadId !== "string" || typeof boardId !== "string") return;
      context.options().onOpenBoard?.(threadId, boardId);
    },
    openArtifact: (threadId: string, artifactId: string) => {
      if (typeof threadId !== "string" || typeof artifactId !== "string") {
        return;
      }
      context.options().onOpenArtifact?.(threadId, artifactId);
    },
    openLibrary: () => context.options().onOpenLibrary?.(),
    openDrive: () => context.options().onOpenDrive?.(),
    openThread: (threadId: string) => {
      if (typeof threadId !== "string") return;
      context.options().onOpenThread?.(threadId);
    },
    closeStudio: () => context.options().onCloseStudio?.(),
  }),
  slots: slot => ({
    root: slot({
      attrs: state => ({
        role: "group",
        "aria-label": "Shell navigation",
        "data-value": state.value,
      }),
    }),
  }),
});

export function ShellAgentSurface({
  state,
  api,
}: {
  state: ShellState;
  api: ShellApi;
}) {
  const navigate = useNavigate();
  const accountId = state.activeAccountId ?? state.home?.workspace.id ?? "";
  const value = React.useMemo(
    () =>
      JSON.stringify({
        view: state.activeNav,
        threadId: state.activeThreadId,
        studioOpen: state.studioOpen,
        studioBoardId: state.studioBoardId,
        studioArtifactId: state.studioArtifactId,
      }),
    [
      state.activeNav,
      state.activeThreadId,
      state.studioArtifactId,
      state.studioBoardId,
      state.studioOpen,
    ],
  );
  const handle = usePrimitive(shellNavigation, {
    value,
    onOpenBoard: (threadId, boardId) => api.openBoard(threadId, boardId),
    onOpenArtifact: (threadId, artifactId) =>
      api.openArtifact(threadId, artifactId),
    onOpenLibrary: () => {
      if (accountId) navigate(accountLibraryPath(accountId));
    },
    onOpenDrive: () => {
      if (accountId) navigate(accountDrivePath(accountId));
    },
    onOpenThread: threadId => api.openThread(threadId),
    onCloseStudio: () => api.closeStudio(),
  });
  return usePart(
    handle,
    "root",
    {},
    { className: "shell-agent-surface" },
    "div",
  );
}
