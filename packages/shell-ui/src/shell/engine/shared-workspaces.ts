import type { IWorkspaceHome } from "@uikit/shell-api/contracts";

export const sharedWorkspaceKey = (workspaceId: string) =>
  `shared:${workspaceId}`;

export const sharedWorkspaceThreads = (
  home: IWorkspaceHome | null | undefined,
) => (home ? home.threads.filter(thread => thread.kind === "thread") : []);
