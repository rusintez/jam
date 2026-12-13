import type { Context } from "hono";
import type { AppEnv } from "./env";

type CommentRow = {
  thread_id: string;
  x: number;
  y: number;
  thread_created_at: number;
  thread_updated_at: number;
  thread_created_by: string;
  thread_resolved_at: number | null;
  thread_object_id: string | null;
  thread_offset_x: number | null;
  thread_offset_y: number | null;
  thread_read_at: number | null;
  message_id: string;
  body: string;
  message_created_at: number;
  author_id: string;
  author_email: string;
  author_name: string | null;
  author_picture: string | null;
};

type CommentThreadPayload = {
  id: string;
  x: number;
  y: number;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
  resolvedAt: number | null;
  objectId: string | null;
  offsetX: number | null;
  offsetY: number | null;
  unread: boolean;
  messages: {
    id: string;
    body: string;
    createdAt: number;
    author: {
      id: string;
      email: string;
      name: string | null;
      picture: string | null;
    };
  }[];
};

const MENTION_PATTERN = /@([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi;

const mentionRecipients = async (
  c: Context<AppEnv>,
  docId: string,
  actorId: string,
  body: string,
) => {
  const emails = [
    ...new Set(
      [...body.matchAll(MENTION_PATTERN)]
        .map(match => match[1]?.toLowerCase())
        .filter((email): email is string => Boolean(email)),
    ),
  ].slice(0, 10);
  const recipients = new Set<string>();
  for (const email of emails) {
    const mention = await c.env.DB.prepare(
      `SELECT u.id FROM users u
       JOIN doc_members m ON m.user_id = u.id
       WHERE m.doc_id = ? AND lower(u.email) = ?`,
    )
      .bind(docId, email)
      .first<{ id: string }>();
    if (mention && mention.id !== actorId) recipients.add(mention.id);
  }
  return recipients;
};

const commentRecipients = async (
  c: Context<AppEnv>,
  docId: string,
  actorId: string,
  threadCreator: string | null,
  body: string,
) => {
  const recipients = new Set<string>();
  if (threadCreator && threadCreator !== actorId) {
    recipients.add(threadCreator);
  } else if (!threadCreator) {
    const owner = await c.env.DB.prepare(
      "SELECT owner_id FROM docs WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(docId)
      .first<{ owner_id: string }>();
    if (owner && owner.owner_id !== actorId) recipients.add(owner.owner_id);
  }
  for (const id of await mentionRecipients(c, docId, actorId, body)) {
    recipients.add(id);
  }
  return recipients;
};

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

export const notifyNewThread = (
  c: Context<AppEnv>,
  docId: string,
  threadId: string,
  actorId: string,
  body: string,
) =>
  notifyComment(c, {
    docId,
    threadId,
    actorId,
    threadCreator: null,
    body,
    kind: body.match(MENTION_PATTERN) ? "mention" : "comment",
  }).catch(() => undefined);

export const notifyReply = (
  c: Context<AppEnv>,
  docId: string,
  threadId: string,
  actorId: string,
  threadCreator: string,
  body: string,
) =>
  notifyComment(c, {
    docId,
    threadId,
    actorId,
    threadCreator,
    body,
    kind: body.match(MENTION_PATTERN) ? "mention" : "reply",
  }).catch(() => undefined);

const notifyComment = async (
  c: Context<AppEnv>,
  args: {
    docId: string;
    threadId: string;
    actorId: string;
    threadCreator: string | null;
    body: string;
    kind: string;
  },
) => {
  const recipients = await commentRecipients(
    c,
    args.docId,
    args.actorId,
    args.threadCreator,
    args.body,
  );
  if (!recipients.size) return;
  const now = Date.now();
  const snippet = args.body.replace(/\s+/g, " ").trim().slice(0, 240);
  await c.env.DB.batch(
    [...recipients].map(userId =>
      c.env.DB.prepare(
        `INSERT INTO notifications
         (id, user_id, doc_id, thread_id, actor_id, kind, body, created_at, read_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      ).bind(
        `ntf-${crypto.randomUUID()}`,
        userId,
        args.docId,
        args.threadId,
        args.actorId,
        args.kind,
        snippet,
        now,
      ),
    ),
  ).catch(() => undefined);
};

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
