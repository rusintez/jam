import type {
  IInboxRow,
  IThreadMessage,
  IThreadSummary,
  IWorkspaceEvent,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { summaryLine } from "../engine/inbox";
import type { IFixtureData } from "./fixture-data";

const messageText = (message: IThreadMessage) =>
  message.parts
    .map(part => {
      if (part.type === "text") return part.text;
      if (part.type === "markdown") return part.markdown;
      return "";
    })
    .filter(Boolean)
    .join(" ");

const inboxRow = (summary: IThreadSummary): IInboxRow => ({
  threadId: summary.id,
  workspaceId: summary.workspaceId,
  threadTitle: summary.title,
  readOnly: summary.readOnly,
  lastMessageAt: summary.lastMessageAt ?? summary.createdAt,
  lastSummary: summary.lastSummary ?? "",
  lastAuthorName: summary.lastAuthorName ?? "Unknown",
});

export const applyFixtureMessageSummary = (
  data: IFixtureData,
  threadId: string,
  message: IThreadMessage,
  emitWorkspace: (workspaceId: string, event: IWorkspaceEvent) => void,
) => {
  const thread = data.threads[threadId];
  if (!thread) return;
  const next: IThreadSummary = {
    ...thread.summary,
    lastMessageAt: message.createdAt,
    lastSummary: summaryLine(messageText(message) || "New activity"),
    lastAuthorName: message.authorName,
  };
  thread.summary = next;
  const home: IWorkspaceHome | undefined = data.workspaces[next.workspaceId];
  if (!home) return;
  home.threads = home.threads.map(item => (item.id === next.id ? next : item));
  const row = inboxRow(next);
  home.inbox = [
    row,
    ...home.inbox.filter(existing => existing.threadId !== next.id),
  ].toSorted((a, b) => b.lastMessageAt - a.lastMessageAt);
  emitWorkspace(next.workspaceId, { type: "thread.updated", thread: next });
  emitWorkspace(next.workspaceId, { type: "inbox.updated", row });
};
