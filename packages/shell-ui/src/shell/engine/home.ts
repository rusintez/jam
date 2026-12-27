import type {
  IThreadSummary,
  IWorkspaceEvent,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { summaryLine, upsertInboxRow } from "./inbox";
import { applyProjectOrder, sameProjectOrder } from "./project-order";

export const inlineSummary = (summary: IThreadSummary): string => {
  if (summary.lastSummary) return summaryLine(summary.lastSummary);
  return `${summary.title}`;
};

export type IHomeViewer = {
  userId: string;
  isPrincipal: boolean;
};

const canViewThread = (
  thread: IThreadSummary,
  viewer: IHomeViewer | undefined,
) => {
  if (!viewer || viewer.isPrincipal) return true;
  return thread.collaborators.some(item => item.userId === viewer.userId);
};

const mergeThreadIntoHome = (
  home: IWorkspaceHome,
  thread: IThreadSummary,
): IWorkspaceHome => {
  const exists = home.threads.some(item => item.id === thread.id);
  const threads = exists
    ? home.threads.map(item => (item.id === thread.id ? thread : item))
    : [...home.threads, thread];
  const inbox =
    thread.lastMessageAt !== null
      ? upsertInboxRow(home.inbox, {
          threadId: thread.id,
          workspaceId: thread.workspaceId,
          threadTitle: thread.title,
          readOnly: thread.readOnly,
          lastMessageAt: thread.lastMessageAt,
          lastSummary: thread.lastSummary ?? inlineSummary(thread),
          lastAuthorName: thread.lastAuthorName ?? "Unknown",
        })
      : home.inbox;
  return { ...home, threads, inbox };
};

const removeThreadFromHome = (
  home: IWorkspaceHome,
  threadId: string,
): IWorkspaceHome => ({
  ...home,
  threads: home.threads.filter(item => item.id !== threadId),
  inbox: home.inbox.filter(row => row.threadId !== threadId),
});

export const updateThreadInHome = (
  home: IWorkspaceHome,
  thread: IThreadSummary,
  viewer?: IHomeViewer,
): IWorkspaceHome => {
  if (thread.workspaceId !== home.workspace.id) return home;
  if (thread.kind === "cos") return home;
  if (thread.archivedAt) return removeThreadFromHome(home, thread.id);
  if (!canViewThread(thread, viewer)) {
    return removeThreadFromHome(home, thread.id);
  }
  return mergeThreadIntoHome(home, thread);
};

const applyProjectCreated = (
  home: IWorkspaceHome,
  project: Extract<IWorkspaceEvent, { type: "project.created" }>["project"],
) => {
  if (project.workspaceId !== home.workspace.id) return home;
  return home.projects.some(item => item.id === project.id)
    ? home
    : { ...home, projects: [...home.projects, project] };
};

const applyProjectUpdated = (
  home: IWorkspaceHome,
  project: Extract<IWorkspaceEvent, { type: "project.updated" }>["project"],
) => {
  if (project.workspaceId !== home.workspace.id) return home;
  if (project.archivedAt) {
    const threadIds = new Set(
      home.threads
        .filter(thread => thread.projectId === project.id)
        .map(thread => thread.id),
    );
    return {
      ...home,
      projects: home.projects.filter(item => item.id !== project.id),
      threads: home.threads.filter(thread => thread.projectId !== project.id),
      inbox: home.inbox.filter(row => !threadIds.has(row.threadId)),
    };
  }
  const exists = home.projects.some(item => item.id === project.id);
  return {
    ...home,
    projects: exists
      ? home.projects.map(item => (item.id === project.id ? project : item))
      : [...home.projects, project],
  };
};

const applyProjectDeleted = (home: IWorkspaceHome, projectId: string) => ({
  ...home,
  projects: home.projects.filter(project => project.id !== projectId),
  threads: home.threads.map(thread =>
    thread.projectId === projectId ? { ...thread, projectId: null } : thread,
  ),
});

const applyProjectReordered = (
  home: IWorkspaceHome,
  event: Extract<IWorkspaceEvent, { type: "project.reordered" }>,
): IWorkspaceHome => {
  if (event.workspaceId !== home.workspace.id) return home;
  if (sameProjectOrder(home.projects, event.projectIds)) return home;
  return {
    ...home,
    projects: applyProjectOrder(home.projects, event.projectIds),
  };
};

const applyProjectEvent = (
  home: IWorkspaceHome,
  event: IWorkspaceEvent,
): IWorkspaceHome | null => {
  if (event.type === "project.created") {
    return applyProjectCreated(home, event.project);
  }
  if (event.type === "project.updated") {
    return applyProjectUpdated(home, event.project);
  }
  if (event.type === "project.deleted") {
    return applyProjectDeleted(home, event.projectId);
  }
  if (event.type === "project.reordered") {
    return applyProjectReordered(home, event);
  }
  return null;
};

const applyHomeThreadEvent = (
  home: IWorkspaceHome,
  event: IWorkspaceEvent,
  viewer?: IHomeViewer,
): IWorkspaceHome => {
  if (event.type === "inbox.updated") {
    if (event.row.workspaceId !== home.workspace.id) return home;
    return { ...home, inbox: upsertInboxRow(home.inbox, event.row) };
  }
  if (event.type === "thread.updated") {
    return updateThreadInHome(home, event.thread, viewer);
  }
  if (event.type === "thread.deleted") {
    return {
      ...home,
      threads: home.threads.filter(thread => thread.id !== event.threadId),
      inbox: home.inbox.filter(row => row.threadId !== event.threadId),
    };
  }
  return applyProjectEvent(home, event) ?? home;
};

const applyUpsertResource = (
  home: IWorkspaceHome,
  resource: Extract<
    IWorkspaceEvent,
    { type: "resource.created" | "resource.updated" }
  >["resource"],
): IWorkspaceHome => {
  const resources = home.resources ?? [];
  if (resource.archivedAt) {
    return {
      ...home,
      resources: resources.filter(item => item.id !== resource.id),
    };
  }
  const exists = resources.some(item => item.id === resource.id);
  return {
    ...home,
    resources: exists
      ? resources.map(item => (item.id === resource.id ? resource : item))
      : [...resources, resource],
  };
};

const applyResourceEvent = (
  home: IWorkspaceHome,
  event: IWorkspaceEvent,
): IWorkspaceHome => {
  if (event.type === "resource.created" || event.type === "resource.updated") {
    if (event.resource.workspaceId !== home.workspace.id) return home;
    return applyUpsertResource(home, event.resource);
  }
  if (event.type === "resource.deleted") {
    return {
      ...home,
      resources: (home.resources ?? []).filter(
        item => item.id !== event.resourceId,
      ),
    };
  }
  return home;
};

const applyHomeEntityEvent = (
  home: IWorkspaceHome,
  event: IWorkspaceEvent,
): IWorkspaceHome => {
  if (event.type === "workspace.updated") {
    if (event.workspace.id !== home.workspace.id) return home;
    return {
      ...home,
      workspace: {
        ...home.workspace,
        name: event.workspace.name,
        slug: event.workspace.slug,
        imageUrl: event.workspace.imageUrl ?? null,
        approvalPolicy:
          event.workspace.approvalPolicy ?? home.workspace.approvalPolicy,
        defaultModelId:
          event.workspace.defaultModelId ?? home.workspace.defaultModelId,
        defaultThinkingLevel:
          event.workspace.defaultThinkingLevel ??
          home.workspace.defaultThinkingLevel,
      },
    };
  }
  return applyResourceEvent(home, event);
};

export const applyAccountEventToHome = (
  home: IWorkspaceHome,
  event: IWorkspaceEvent,
  viewer?: IHomeViewer,
): IWorkspaceHome => {
  const next = applyHomeThreadEvent(home, event, viewer);
  return next === home ? applyHomeEntityEvent(home, event) : next;
};
