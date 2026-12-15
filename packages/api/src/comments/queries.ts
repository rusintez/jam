import type { Context } from "hono";
import type { AppEnv } from "../env";
import type { CommentRow } from "./types";
import { groupCommentRows } from "./mappers";
import { notifyReply } from "./notifications";

export const insertCommentReply = async (
  c: Context<AppEnv>,
  docId: string,
  threadId: string,
  actor: { id: string },
  threadCreator: string,
  body: string,
) => {
  const now = Date.now();
  const messageId = `msg-${crypto.randomUUID()}`;
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO comment_messages (id, thread_id, author_id, body, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).bind(messageId, threadId, actor.id, body, now),
    c.env.DB.prepare(
      "UPDATE comment_threads SET updated_at = ? WHERE id = ?",
    ).bind(now, threadId),
    c.env.DB.prepare(
      `INSERT INTO comment_reads (user_id, thread_id, read_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, thread_id) DO UPDATE SET read_at = excluded.read_at`,
    ).bind(actor.id, threadId, now),
  ]);
  await notifyReply(c, docId, threadId, actor.id, threadCreator, body);
  return { now, messageId };
};

export const loadCommentThreads = async (
  c: Context<AppEnv>,
  docId: string,
  userId: string,
) => {
  const rows = await c.env.DB.prepare(
    `SELECT t.id AS thread_id, t.x, t.y, t.created_at AS thread_created_at,
            t.updated_at AS thread_updated_at, t.created_by AS thread_created_by,
            t.resolved_at AS thread_resolved_at,
            t.anchor_object_id AS thread_object_id,
            t.anchor_offset_x AS thread_offset_x,
            t.anchor_offset_y AS thread_offset_y,
            m.id AS message_id, m.body, m.created_at AS message_created_at,
            u.id AS author_id, u.email AS author_email,
            u.name AS author_name, u.picture AS author_picture,
            r.read_at AS thread_read_at
     FROM comment_threads t
     JOIN comment_messages m ON m.thread_id = t.id
     JOIN users u ON u.id = m.author_id
     LEFT JOIN comment_reads r ON r.thread_id = t.id AND r.user_id = ?
     WHERE t.doc_id = ? AND t.resolved_at IS NULL
     ORDER BY t.updated_at DESC, m.created_at ASC`,
  )
    .bind(userId, docId)
    .all<CommentRow>();
  return groupCommentRows(rows.results ?? []);
};

export const insertCommentThread = (
  c: Context<AppEnv>,
  args: {
    docId: string;
    threadId: string;
    messageId: string;
    x: number;
    y: number;
    account: {
      id: string;
      email: string;
      name?: string | null;
      picture?: string | null;
    };
    now: number;
    objectId?: string;
    offsetX?: number;
    offsetY?: number;
    body: string;
  },
) =>
  c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO comment_threads
         (id, doc_id, x, y, created_by, created_at, updated_at,
          anchor_object_id, anchor_offset_x, anchor_offset_y)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      args.threadId,
      args.docId,
      args.x,
      args.y,
      args.account.id,
      args.now,
      args.now,
      args.objectId ?? null,
      args.objectId ? (args.offsetX ?? 0) : null,
      args.objectId ? (args.offsetY ?? 0) : null,
    ),
    c.env.DB.prepare(
      `INSERT INTO comment_messages (id, thread_id, author_id, body, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).bind(args.messageId, args.threadId, args.account.id, args.body, args.now),
    c.env.DB.prepare(
      `INSERT INTO comment_reads (user_id, thread_id, read_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, thread_id) DO UPDATE SET read_at = excluded.read_at`,
    ).bind(args.account.id, args.threadId, args.now),
  ]);
