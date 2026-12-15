import type {
  ICollaborator,
  IProject,
  IThreadSummary,
} from "@uikit/shell-api/contracts";

export type IThreadGroup = {
  project: IProject | null;
  threads: IThreadSummary[];
};

export const groupThreads = (
  projects: readonly IProject[],
  threads: readonly IThreadSummary[],
): IThreadGroup[] => {
  const groups: IThreadGroup[] = projects.map(project => ({
    project,
    threads: threads.filter(thread => thread.projectId === project.id),
  }));
  const known = new Set(projects.map(project => project.id));
  const ungrouped = threads.filter(
    thread => !thread.projectId || !known.has(thread.projectId),
  );
  return ungrouped.length
    ? [...groups, { project: null, threads: ungrouped }]
    : groups;
};

export const threadsForRole = (
  threads: readonly IThreadSummary[],
  principal: boolean,
) =>
  principal
    ? threads.filter(thread => thread.kind === "thread")
    : threads.filter(thread => thread.kind === "thread");

export const avatarOverflow = (
  collaborators: readonly ICollaborator[],
  limit = 3,
) => ({
  visible: collaborators.slice(0, limit),
  overflow: Math.max(0, collaborators.length - limit),
});
