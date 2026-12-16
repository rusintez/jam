import type {
  IThreadSummary,
  IWorkspaceEvent,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { summaryLine, upsertInboxRow } from "./inbox";

export const inlineSummary = (summary: IThreadSummary): string => {
  if (summary.lastSummary) return summaryLine(summary.lastSummary);
  return `${summary.title}`;
};

export const updateThreadInHome = (
  home: IWorkspaceHome,
  thread: IThreadSummary,
): IWorkspaceHome => {
  if (thread.workspaceId !== home.workspace.id) return home;
  if (thread.kind === "cos") return home;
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

export const applyWorkspaceEventToHome = (
  home: IWorkspaceHome,
  event: IWorkspaceEvent,
): IWorkspaceHome => {
  if (event.type === "inbox.updated") {
    if (event.row.workspaceId !== home.workspace.id) return home;
    return { ...home, inbox: upsertInboxRow(home.inbox, event.row) };
  }
  if (event.type === "thread.updated") {
    return updateThreadInHome(home, event.thread);
  }
  if (event.type === "thread.deleted") {
    return {
      ...home,
      threads: home.threads.filter(thread => thread.id !== event.threadId),
      inbox: home.inbox.filter(row => row.threadId !== event.threadId),
    };
  }
  return home;
};
