import type { Context } from "hono";
import type { AppEnv } from "../env";

export const MENTION_PATTERN = /@([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi;

export const mentionRecipients = async (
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

export const commentRecipients = async (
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

export const notifyComment = async (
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
