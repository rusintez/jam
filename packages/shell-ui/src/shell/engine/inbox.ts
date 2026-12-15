import type { IInboxRow } from "@uikit/shell-api/contracts";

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
