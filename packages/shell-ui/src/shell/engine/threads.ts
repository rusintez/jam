import type {
  ICollaborator,
  IProject,
  IThreadSummary,
} from "@uikit/shell-api/contracts";

export type IThreadGroup = {
  project: IProject;
  threads: IThreadSummary[];
};

export type IThreadBuckets = {
  unfiled: IThreadSummary[];
  projects: IThreadGroup[];
};

export const groupThreads = (
  projects: readonly IProject[],
  threads: readonly IThreadSummary[],
): IThreadBuckets => {
  const byProject = new Map<string, IThreadSummary[]>(
    projects.map(project => [project.id, []]),
  );
  const unfiled: IThreadSummary[] = [];
  for (const thread of threads) {
    const bucket = thread.projectId
      ? byProject.get(thread.projectId)
      : undefined;
    if (bucket) bucket.push(thread);
    else unfiled.push(thread);
  }
  return {
    unfiled,
    projects: projects.map(project => ({
      project,
      threads: byProject.get(project.id) ?? [],
    })),
  };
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
