import type { CommentRow, CommentThreadPayload } from "./types";

export const commentAuthor = (account: {
  id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
}) => ({
  id: account.id,
  email: account.email,
  name: account.name ?? null,
  picture: account.picture ?? null,
});

export const groupCommentRows = (rows: CommentRow[]) => {
  const threads = new Map<string, CommentThreadPayload>();
  for (const row of rows) {
    let thread = threads.get(row.thread_id);
    if (!thread) {
      thread = {
        id: row.thread_id,
        x: row.x,
        y: row.y,
        createdAt: row.thread_created_at,
        updatedAt: row.thread_updated_at,
        createdBy: row.thread_created_by,
        resolvedAt: row.thread_resolved_at,
        objectId: row.thread_object_id,
        offsetX: row.thread_offset_x,
        offsetY: row.thread_offset_y,
        unread: false,
        messages: [],
      };
      threads.set(thread.id, thread);
    }
    thread.messages.push({
      id: row.message_id,
      body: row.body,
      createdAt: row.message_created_at,
      author: {
        id: row.author_id,
        email: row.author_email,
        name: row.author_name,
        picture: row.author_picture,
      },
    });
  }
  for (const thread of threads.values()) {
    const last = thread.messages[thread.messages.length - 1];
    const readAt = rows.find(
      row => row.thread_id === thread.id,
    )?.thread_read_at;
    thread.unread = Boolean(last && (!readAt || last.createdAt > readAt));
  }
  return [...threads.values()];
};

export const newCommentPayload = (
  threadId: string,
  x: number,
  y: number,
  now: number,
  account: {
    id: string;
    email: string;
    name?: string | null;
    picture?: string | null;
  },
  objectId: string | undefined,
  offsetX: number | undefined,
  offsetY: number | undefined,
  messageId: string,
  body: string,
): CommentThreadPayload => ({
  id: threadId,
  x,
  y,
  createdAt: now,
  updatedAt: now,
  createdBy: account.id,
  resolvedAt: null,
  objectId: objectId ?? null,
  offsetX: objectId ? (offsetX ?? 0) : null,
  offsetY: objectId ? (offsetY ?? 0) : null,
  unread: false,
  messages: [
    {
      id: messageId,
      body,
      createdAt: now,
      author: commentAuthor(account),
    },
  ],
});
