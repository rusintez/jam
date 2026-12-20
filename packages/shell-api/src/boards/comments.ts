import {
  AGENT_AUTHOR_NAME,
  AGENT_AUTHOR_USER_ID,
  type IBoardCommentThread,
} from "../contracts";
import type { Env } from "../env";
import { boardStub, requireBoardAccess } from "./store";

type ICommentUser = {
  id: string;
  email: string;
  name: string;
  picture: string | null;
};

const loadCommentUser = async (env: Env, userId: string) => {
  const user = await env.DB.prepare(
    "SELECT id, email, name, picture FROM users WHERE id = ?",
  )
    .bind(userId)
    .first<ICommentUser>();
  if (!user) throw new Error("User not found");
  return user;
};

type IThreadRow = {
  id: string;
  board_id: string;
  x: number;
  y: number;
  object_id: string | null;
  offset_x: number | null;
  offset_y: number | null;
  resolved_at: number | null;
  created_by: string;
  created_at: number;
  updated_at: number;
};

type IMessageRow = {
  id: string;
  thread_id: string;
  body: string;
  created_at: number;
  author_user_id: string;
  author_name: string;
  author_picture: string | null;
  email: string | null;
};

const threadMessages = async (env: Env, boardId: string) => {
  const rows = await env.DB.prepare(
    `SELECT m.id, m.thread_id, m.body, m.created_at, m.author_user_id,
            m.author_name, m.author_picture, u.email
     FROM board_comment_messages m
     LEFT JOIN users u ON u.id = m.author_user_id
     WHERE m.board_id = ?
     ORDER BY m.created_at ASC`,
  )
    .bind(boardId)
    .all<IMessageRow>();
  const byThread = new Map<string, IBoardCommentThread["messages"]>();
  for (const row of rows.results) {
    const list = byThread.get(row.thread_id) ?? [];
    list.push({
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
      author: {
        id: row.author_user_id,
        email: row.email ?? "",
        name: row.author_name,
        picture: row.author_picture,
      },
    });
    byThread.set(row.thread_id, list);
  }
  return byThread;
};

const toThread = (
  row: IThreadRow,
  messages: IBoardCommentThread["messages"],
): IBoardCommentThread => ({
  id: row.id,
  x: row.x,
  y: row.y,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  createdBy: row.created_by,
  resolvedAt: row.resolved_at,
  objectId: row.object_id,
  offsetX: row.offset_x,
  offsetY: row.offset_y,
  unread: false,
  messages,
});

const readTimesForUser = async (env: Env, boardId: string, userId: string) => {
  const rows = await env.DB.prepare(
    `SELECT thread_id, read_at FROM board_comment_reads
     WHERE board_id = ? AND user_id = ?`,
  )
    .bind(boardId, userId)
    .all<{ thread_id: string; read_at: number }>();
  return new Map(rows.results.map(row => [row.thread_id, row.read_at]));
};

const threadIsUnread = (
  messages: IBoardCommentThread["messages"],
  readAt: number,
  userId: string,
) =>
  messages.some(
    message => message.createdAt > readAt && message.author.id !== userId,
  );

export const listBoardComments = async (
  env: Env,
  boardId: string,
  includeResolved = false,
  userId?: string,
) => {
  const rows = await env.DB.prepare(
    `SELECT * FROM board_comment_threads
     WHERE board_id = ? ${includeResolved ? "" : "AND resolved_at IS NULL"}
     ORDER BY created_at DESC`,
  )
    .bind(boardId)
    .all<IThreadRow>();
  const messages = await threadMessages(env, boardId);
  const readTimes = userId
    ? await readTimesForUser(env, boardId, userId)
    : null;
  return rows.results.map(row => {
    const threadMessagesForRow = messages.get(row.id) ?? [];
    const base = toThread(row, threadMessagesForRow);
    if (!userId || !readTimes) return base;
    return {
      ...base,
      unread: threadIsUnread(
        threadMessagesForRow,
        readTimes.get(row.id) ?? 0,
        userId,
      ),
    };
  });
};

export const markBoardCommentRead = async (
  env: Env,
  userId: string,
  boardId: string,
  threadId: string,
) => {
  await requireBoardAccess(env, userId, boardId);
  const thread = await loadThread(env, boardId, threadId);
  if (!thread) throw new Error("Comment not found");
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO board_comment_reads (board_id, thread_id, user_id, read_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(board_id, thread_id, user_id)
     DO UPDATE SET read_at = excluded.read_at`,
  )
    .bind(boardId, threadId, userId, now)
    .run();
  return { ok: true };
};

export const getBoardCommentThread = (
  env: Env,
  boardId: string,
  threadId: string,
) => loadThread(env, boardId, threadId);

const broadcast = async (env: Env, boardId: string, payload: unknown) => {
  await boardStub(env, boardId)
    .fetch("https://board.internal/event", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    })
    .catch(() => undefined);
};

const loadThread = async (env: Env, boardId: string, threadId: string) => {
  const row = await env.DB.prepare(
    "SELECT * FROM board_comment_threads WHERE id = ? AND board_id = ?",
  )
    .bind(threadId, boardId)
    .first<IThreadRow>();
  if (!row) return null;
  const messages = await env.DB.prepare(
    `SELECT m.id, m.thread_id, m.body, m.created_at, m.author_user_id,
            m.author_name, m.author_picture, u.email
     FROM board_comment_messages m
     LEFT JOIN users u ON u.id = m.author_user_id
     WHERE m.thread_id = ? ORDER BY m.created_at ASC`,
  )
    .bind(threadId)
    .all<IMessageRow>();
  return toThread(
    row,
    messages.results.map(message => ({
      id: message.id,
      body: message.body,
      createdAt: message.created_at,
      author: {
        id: message.author_user_id,
        email: message.email ?? "",
        name: message.author_name,
        picture: message.author_picture,
      },
    })),
  );
};

type ICommentThreadInsert = {
  threadId: string;
  boardId: string;
  workspaceId: string;
  userId: string;
  user: ICommentUser;
  now: number;
  x: number;
  y: number;
  body: string;
  objectId?: string;
  offsetX?: number;
  offsetY?: number;
};

const insertCommentThread = async (env: Env, input: ICommentThreadInsert) => {
  const messageId = `bcmsg-${crypto.randomUUID()}`;
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO board_comment_threads
        (id, board_id, workspace_id, x, y, object_id, offset_x, offset_y,
         resolved_at, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
    ).bind(
      input.threadId,
      input.boardId,
      input.workspaceId,
      input.x,
      input.y,
      input.objectId ?? null,
      input.offsetX ?? null,
      input.offsetY ?? null,
      input.userId,
      input.now,
      input.now,
    ),
    env.DB.prepare(
      `INSERT INTO board_comment_messages
        (id, thread_id, board_id, author_user_id, author_name, author_picture, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      messageId,
      input.threadId,
      input.boardId,
      input.userId,
      input.user.name,
      input.user.picture,
      input.body,
      input.now,
    ),
  ]);
};

export const createBoardComment = async (
  env: Env,
  userId: string,
  boardId: string,
  input: {
    x: number;
    y: number;
    body: string;
    objectId?: string;
    offsetX?: number;
    offsetY?: number;
  },
) => {
  const access = await requireBoardAccess(env, userId, boardId);
  const user = await loadCommentUser(env, userId);
  const now = Date.now();
  const threadId = `bcmt-${crypto.randomUUID()}`;
  await insertCommentThread(env, {
    ...input,
    threadId,
    boardId,
    workspaceId: access.board.workspace_id,
    userId,
    user,
    now,
  });
  const thread = await loadThread(env, boardId, threadId);
  if (!thread) throw new Error("Could not create comment");
  await broadcast(env, boardId, { type: "comment.created", thread });
  return thread;
};

const insertReply = async (
  env: Env,
  input: {
    threadId: string;
    boardId: string;
    user: ICommentUser;
    body: string;
    now: number;
  },
) => {
  const messageId = `bcmsg-${crypto.randomUUID()}`;
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO board_comment_messages
        (id, thread_id, board_id, author_user_id, author_name, author_picture, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      messageId,
      input.threadId,
      input.boardId,
      input.user.id,
      input.user.name,
      input.user.picture,
      input.body,
      input.now,
    ),
    env.DB.prepare(
      "UPDATE board_comment_threads SET updated_at = ? WHERE id = ?",
    ).bind(input.now, input.threadId),
  ]);
  return messageId;
};

export const replyBoardComment = async (
  env: Env,
  userId: string,
  boardId: string,
  threadId: string,
  body: string,
) => {
  await requireBoardAccess(env, userId, boardId);
  const thread = await loadThread(env, boardId, threadId);
  if (!thread) throw new Error("Comment not found");
  const user = await loadCommentUser(env, userId);
  const now = Date.now();
  const messageId = await insertReply(env, {
    threadId,
    boardId,
    user,
    body,
    now,
  });
  const updated = await loadThread(env, boardId, threadId);
  if (!updated) throw new Error("Comment not found");
  await broadcast(env, boardId, {
    type: "comment.updated",
    thread: updated,
  });
  return {
    message: {
      id: messageId,
      body,
      createdAt: now,
      author: user,
    },
    thread: updated,
  };
};

const agentUser: ICommentUser = {
  id: AGENT_AUTHOR_USER_ID,
  email: "",
  name: AGENT_AUTHOR_NAME,
  picture: null,
};

export const addAgentBoardCommentReply = async (
  env: Env,
  input: { boardId: string; threadId: string; body: string },
) => {
  const existing = await loadThread(env, input.boardId, input.threadId);
  if (!existing) throw new Error("Comment not found");
  const now = Date.now();
  const messageId = await insertReply(env, {
    threadId: input.threadId,
    boardId: input.boardId,
    user: agentUser,
    body: input.body,
    now,
  });
  const updated = await loadThread(env, input.boardId, input.threadId);
  if (!updated) throw new Error("Comment not found");
  await broadcast(env, input.boardId, {
    type: "comment.updated",
    thread: updated,
  });
  return {
    message: {
      id: messageId,
      body: input.body,
      createdAt: now,
      author: agentUser,
    },
    thread: updated,
  };
};

export const updateAgentBoardCommentReply = async (
  env: Env,
  input: {
    boardId: string;
    threadId: string;
    messageId: string;
    body: string;
  },
) => {
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE board_comment_messages SET body = ?
       WHERE id = ? AND thread_id = ? AND board_id = ? AND author_user_id = ?`,
    ).bind(
      input.body,
      input.messageId,
      input.threadId,
      input.boardId,
      AGENT_AUTHOR_USER_ID,
    ),
    env.DB.prepare(
      "UPDATE board_comment_threads SET updated_at = ? WHERE id = ?",
    ).bind(Date.now(), input.threadId),
  ]);
  const updated = await loadThread(env, input.boardId, input.threadId);
  if (updated) {
    await broadcast(env, input.boardId, {
      type: "comment.updated",
      thread: updated,
    });
  }
  return updated;
};

export const resolveBoardComment = async (
  env: Env,
  userId: string,
  boardId: string,
  threadId: string,
  resolved: boolean,
) => {
  await requireBoardAccess(env, userId, boardId);
  const thread = await loadThread(env, boardId, threadId);
  if (!thread) throw new Error("Comment not found");
  const resolvedAt = resolved ? Date.now() : null;
  await env.DB.prepare(
    "UPDATE board_comment_threads SET resolved_at = ?, updated_at = ? WHERE id = ?",
  )
    .bind(resolvedAt, Date.now(), threadId)
    .run();
  const updated = await loadThread(env, boardId, threadId);
  if (updated)
    await broadcast(env, boardId, { type: "comment.updated", thread: updated });
  return updated!;
};

export const deleteBoardComment = async (
  env: Env,
  userId: string,
  boardId: string,
  threadId: string,
  principal: boolean,
) => {
  const thread = await loadThread(env, boardId, threadId);
  if (!thread) throw new Error("Comment not found");
  if (!principal && thread.createdBy !== userId) {
    throw new Error("Only the author can delete this thread");
  }
  await env.DB.batch([
    env.DB.prepare(
      "DELETE FROM board_comment_messages WHERE thread_id = ?",
    ).bind(threadId),
    env.DB.prepare("DELETE FROM board_comment_threads WHERE id = ?").bind(
      threadId,
    ),
  ]);
  await broadcast(env, boardId, { type: "comment.deleted", threadId });
  return { ok: true };
};
