import type {
  IInboxRow,
  IThreadSnapshot,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";

export const summaryLine = (text: string, maxLength = 120) => {
  const line =
    text
      .split(/\r?\n/)
      .map(part => part.trim())
      .find(Boolean) ?? "";
  const collapsed = line.replace(/\s+/g, " ");
  if (collapsed.length <= maxLength) return collapsed;
  return `${collapsed.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
};

export const sortInbox = (rows: readonly IInboxRow[]): IInboxRow[] =>
  rows.toSorted(
    (a, b) =>
      b.lastMessageAt - a.lastMessageAt || a.threadId.localeCompare(b.threadId),
  );

export const upsertInboxRow = (
  rows: readonly IInboxRow[],
  row: IInboxRow,
): IInboxRow[] =>
  sortInbox([
    ...rows.filter(existing => existing.threadId !== row.threadId),
    row,
  ]);

const shortDate = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});
const longDate = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export const inboxTime = (timestamp: number, now: number) => {
  const minutes = Math.floor((now - timestamp) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  const sameYear =
    new Date(timestamp).getFullYear() === new Date(now).getFullYear();
  return (sameYear ? shortDate : longDate).format(timestamp);
};

export const inboxUnread = (home: IWorkspaceHome, row: IInboxRow) =>
  (home.inboxReadThrough?.[row.threadId] ?? -1) < row.lastMessageAt;

export const unreadInboxCount = (home: IWorkspaceHome | null) =>
  home?.inbox.filter(row => inboxUnread(home, row)).length ?? 0;

export const visibleInboxReply = (
  home: IWorkspaceHome | null,
  snapshot: IThreadSnapshot,
) => {
  if (!home || snapshot.thread.kind !== "thread") return null;
  const row = home.inbox.find(item => item.threadId === snapshot.thread.id);
  if (!row || !inboxUnread(home, row)) return null;
  const last = snapshot.messages.findLast(
    message => !message.id.startsWith("local:"),
  );
  if (!last || last.createdAt < row.lastMessageAt) return null;
  return row.lastMessageAt;
};

// A workspace refresh started before a read was saved can arrive afterwards.
export const preserveInboxReads = (
  current: IWorkspaceHome | null,
  incoming: IWorkspaceHome,
): IWorkspaceHome => {
  if (current?.workspace.id !== incoming.workspace.id) return incoming;
  const reads = { ...incoming.inboxReadThrough };
  for (const { threadId } of incoming.inbox) {
    const local = current.inboxReadThrough?.[threadId];
    if (local !== undefined && local > (reads[threadId] ?? -1)) {
      reads[threadId] = local;
    }
  }
  return { ...incoming, inboxReadThrough: reads };
};
