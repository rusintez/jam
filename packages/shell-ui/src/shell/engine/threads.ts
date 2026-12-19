import {
  AGENT_AUTHOR_NAME,
  type ICollaborator,
  type IProject,
  type IThreadSummary,
  type IWorkspaceHome,
} from "@uikit/shell-api/contracts";

export type IThreadGroup = {
  project: IProject;
  threads: IThreadSummary[];
};

export type IThreadBuckets = {
  unfiled: IThreadSummary[];
  projects: IThreadGroup[];
};

export type IThreadSidebarStatus = "working" | "approval" | "unread";
const AGENT_AUTHOR_NAMES = new Set([AGENT_AUTHOR_NAME, "Astra"]);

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

const isUnreadAgentReply = (home: IWorkspaceHome, thread: IThreadSummary) => {
  if (
    thread.lastMessageAt === null ||
    !AGENT_AUTHOR_NAMES.has(thread.lastAuthorName ?? "")
  ) {
    return false;
  }
  const readThrough = home.inboxReadThrough?.[thread.id] ?? -1;
  return readThrough < thread.lastMessageAt;
};

export const threadSidebarStatus = (
  home: IWorkspaceHome | null,
  thread: IThreadSummary,
): IThreadSidebarStatus | null => {
  if (thread.agentStatus === "approval") return "approval";
  if (thread.agentStatus === "working") return "working";
  return home && isUnreadAgentReply(home, thread) ? "unread" : null;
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
