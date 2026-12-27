import type {
  IThreadSummary,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";

export const sharedWorkspaceKey = (workspaceId: string) =>
  `shared:${workspaceId}`;

export const sharedWorkspaceThreads = (
  home: IWorkspaceHome | null | undefined,
) => (home ? home.threads.filter(thread => thread.kind === "thread") : []);

export type ISharedThreadEntry = {
  thread: IThreadSummary;
  workspace: IWorkspaceSummary;
  projectName: string | null;
};

const projectNameFor = (home: IWorkspaceHome, thread: IThreadSummary) =>
  thread.projectId
    ? (home.projects.find(project => project.id === thread.projectId)?.name ??
      null)
    : null;

export const sharedThreadEntries = (
  workspaces: readonly IWorkspaceSummary[],
  homes: Readonly<Record<string, IWorkspaceHome | null | undefined>>,
  excludeThreadIds: ReadonlySet<string> = new Set(),
): ISharedThreadEntry[] => {
  const entries: ISharedThreadEntry[] = [];
  for (const workspace of workspaces) {
    if (workspace.role !== "member") continue;
    const home = homes[workspace.id];
    if (!home) continue;
    for (const thread of sharedWorkspaceThreads(home)) {
      if (excludeThreadIds.has(thread.id)) continue;
      entries.push({
        thread,
        workspace,
        projectName: projectNameFor(home, thread),
      });
    }
  }
  return entries;
};
