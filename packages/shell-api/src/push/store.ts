import type {
  IArtifactComment,
  IBoardCommentMessage,
  IPushConfig,
  IPushSubscribeInput,
} from "../contracts";
import type { IThreadMessage } from "../contracts";
import type { IThreadRow } from "../db/rows";
import { messageText } from "../db/rows";
import { sanitizePushPayload } from "./plain-text";
import type { Env } from "../env";
import {
  pushArtifactCommentPath,
  pushBoardCommentPath,
  pushInboxPath,
  pushThreadPath,
} from "./links";
import { sendWebPush } from "./webpush";

export type IPushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: number;
  last_used_at: number | null;
};

export const getPushConfig = (env: Env): IPushConfig => ({
  enabled: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
  publicKey: env.VAPID_PUBLIC_KEY ?? null,
});

export const upsertPushSubscription = async (
  env: Env,
  userId: string,
  input: IPushSubscribeInput,
) => {
  let url: URL;
  try {
    url = new URL(input.endpoint);
  } catch {
    throw new Error("Invalid endpoint");
  }
  if (url.protocol !== "https:") throw new Error("Endpoint must be https");
  const id = `push-${crypto.randomUUID()}`;
  await env.DB.prepare(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at, last_used_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL)
     ON CONFLICT(endpoint) DO UPDATE SET
       user_id = excluded.user_id,
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       created_at = excluded.created_at,
       last_used_at = NULL`,
  )
    .bind(
      id,
      userId,
      input.endpoint,
      input.keys.p256dh,
      input.keys.auth,
      Date.now(),
    )
    .run();
  const row = await env.DB.prepare(
    "SELECT id FROM push_subscriptions WHERE endpoint = ?",
  )
    .bind(input.endpoint)
    .first<{ id: string }>();
  return row?.id ?? id;
};

export const removePushSubscription = async (
  env: Env,
  userId: string,
  endpoint: string,
) => {
  await env.DB.prepare(
    "DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?",
  )
    .bind(userId, endpoint)
    .run();
};

export const listUserPushSubscriptions = async (env: Env, userId: string) =>
  env.DB.prepare("SELECT * FROM push_subscriptions WHERE user_id = ?")
    .bind(userId)
    .all<IPushSubscriptionRow>();

const listSubscriptionsForUsers = async (env: Env, userIds: string[]) => {
  if (userIds.length === 0) return [];
  const placeholders = userIds.map(() => "?").join(",");
  const rows = await env.DB.prepare(
    `SELECT * FROM push_subscriptions WHERE user_id IN (${placeholders})`,
  )
    .bind(...userIds)
    .all<IPushSubscriptionRow>();
  return rows.results;
};

const threadRecipients = async (env: Env, threadId: string) => {
  const rows = await env.DB.prepare(
    `SELECT DISTINCT user_id FROM (
       SELECT tm.user_id AS user_id FROM thread_members tm WHERE tm.thread_id = ?
       UNION
       SELECT a.principal_user_id AS user_id FROM threads t
       JOIN workspaces w ON w.id = t.workspace_id
       JOIN accounts a ON a.id = w.account_id
       WHERE t.id = ?
     )`,
  )
    .bind(threadId, threadId)
    .all<{ user_id: string }>();
  return rows.results.map(row => row.user_id);
};

const deleteSubscription = async (env: Env, id: string) => {
  await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?")
    .bind(id)
    .run();
};

const markUsed = async (env: Env, id: string) => {
  await env.DB.prepare(
    "UPDATE push_subscriptions SET last_used_at = ? WHERE id = ?",
  )
    .bind(Date.now(), id)
    .run();
};

export const deliverPush = async (
  env: Env,
  subscriptions: IPushSubscriptionRow[],
  payload: Record<string, unknown>,
) => {
  const safePayload = sanitizePushPayload(payload);
  let sent = 0;
  let failed = 0;
  let configured = true;
  await Promise.all(
    subscriptions.map(async subscription => {
      try {
        const result = await sendWebPush(env, subscription, safePayload);
        if (result.reason === "not_configured") configured = false;
        if (result.ok) {
          sent += 1;
          await markUsed(env, subscription.id);
        } else {
          failed += 1;
          if (result.status === 404 || result.status === 410) {
            await deleteSubscription(env, subscription.id);
          }
        }
      } catch (error) {
        failed += 1;
        console.error("push delivery failed", error);
      }
    }),
  );
  return { configured, sent, failed };
};

export const sendTestPush = async (
  env: Env,
  userId: string,
  workspaceId?: string,
) => {
  const rows = await listUserPushSubscriptions(env, userId);
  if (!getPushConfig(env).enabled) {
    return { configured: false, sent: 0, failed: 0 };
  }
  return deliverPush(env, rows.results, {
    title: "Shell notifications are on",
    body: "You'll get notified when Breezy replies in your threads.",
    url: workspaceId ? pushInboxPath(workspaceId) : "/",
    tag: "shell-test",
  });
};

export const notifyThreadAccess = async (
  env: Env,
  input: {
    thread: IThreadRow;
    userId: string;
    actorName: string;
  },
) => {
  if (!getPushConfig(env).enabled) return;
  const subscriptions = await listUserPushSubscriptions(env, input.userId);
  if (subscriptions.results.length === 0) return;
  const workspace = await env.DB.prepare(
    "SELECT name FROM workspaces WHERE id = ?",
  )
    .bind(input.thread.workspace_id)
    .first<{ name: string }>();
  await deliverPush(env, subscriptions.results, {
    title: `Added to “${input.thread.title}”`,
    body: `${input.actorName} gave you access to this thread in ${workspace?.name ?? "Shell"}.`,
    url: pushThreadPath(input.thread.workspace_id, input.thread.id),
    tag: `thread-access:${input.thread.id}`,
    threadId: input.thread.id,
    workspaceId: input.thread.workspace_id,
  });
};

export const notifyThreadReply = async (
  env: Env,
  thread: IThreadRow,
  message: IThreadMessage,
) => {
  if (!getPushConfig(env).enabled) return;
  const recipients = await threadRecipients(env, thread.id);
  const subscriptions = await listSubscriptionsForUsers(env, recipients);
  if (subscriptions.length === 0) return;
  const body = messageText(message.parts) || "New reply";
  await deliverPush(env, subscriptions, {
    title: thread.title,
    body,
    url: pushThreadPath(thread.workspace_id, thread.id),
    tag: `thread:${thread.id}`,
    threadId: thread.id,
    workspaceId: thread.workspace_id,
  });
};

export const notifyMentions = async (
  env: Env,
  thread: IThreadRow,
  input: {
    actorName: string;
    recipientIds: readonly string[];
    body: string;
  },
) => {
  if (!getPushConfig(env).enabled) return;
  const ids = [...new Set(input.recipientIds.filter(Boolean))];
  if (ids.length === 0) return;
  const subscriptions = await listSubscriptionsForUsers(env, ids);
  if (subscriptions.length === 0) return;
  await deliverPush(env, subscriptions, {
    title: `${input.actorName} mentioned you in ${thread.title}`,
    body: input.body || "You were mentioned in a thread",
    url: pushThreadPath(thread.workspace_id, thread.id),
    tag: `mention:${thread.id}`,
    threadId: thread.id,
    workspaceId: thread.workspace_id,
  });
};

export const notifyApprovalRequested = async (
  env: Env,
  input: {
    workspaceId: string;
    threadId: string;
    threadTitle: string;
    approvalId: string;
    title: string;
    description: string;
    toolName: string;
  },
) => {
  if (!getPushConfig(env).enabled) return;
  const principal = await env.DB.prepare(
    `SELECT a.principal_user_id AS user_id
     FROM accounts a JOIN workspaces w ON w.account_id = a.id
     WHERE w.id = ?`,
  )
    .bind(input.workspaceId)
    .first<{ user_id: string }>();
  if (!principal) return;
  const subscriptions = await listUserPushSubscriptions(env, principal.user_id);
  if (subscriptions.results.length === 0) return;
  await deliverPush(env, subscriptions.results, {
    title: `Approval needed: ${input.title}`,
    body: input.description,
    url: pushThreadPath(input.workspaceId, input.threadId),
    tag: `approval:${input.approvalId}`,
    threadId: input.threadId,
    workspaceId: input.workspaceId,
    approvalId: input.approvalId,
    toolName: input.toolName,
  });
};

export const notifyBoardComment = async (
  env: Env,
  input: {
    workspaceId: string;
    threadId: string;
    boardId: string;
    boardTitle: string;
    commentThreadId: string;
    comment: IBoardCommentMessage;
  },
) => {
  if (!getPushConfig(env).enabled) return;
  const recipients = (await threadRecipients(env, input.threadId)).filter(
    userId => userId !== input.comment.author.id,
  );
  const subscriptions = await listSubscriptionsForUsers(env, recipients);
  if (subscriptions.length === 0) return;
  const authorName =
    input.comment.author.name?.trim() ||
    input.comment.author.email.split("@")[0] ||
    "Someone";
  await deliverPush(env, subscriptions, {
    title: `New comment on “${input.boardTitle}”`,
    body: `${authorName}: ${input.comment.body}`,
    url: pushBoardCommentPath(input),
    tag: `board-comment:${input.comment.id}`,
    threadId: input.threadId,
    workspaceId: input.workspaceId,
    boardId: input.boardId,
    commentId: input.commentThreadId,
  });
};

export const notifyArtifactComment = async (
  env: Env,
  input: {
    workspaceId: string;
    threadId: string;
    artifactId: string;
    artifactTitle: string;
    comment: IArtifactComment;
  },
) => {
  if (!getPushConfig(env).enabled) return;
  const recipients = (await threadRecipients(env, input.threadId)).filter(
    userId => userId !== input.comment.authorUserId,
  );
  const subscriptions = await listSubscriptionsForUsers(env, recipients);
  if (subscriptions.length === 0) return;
  const body = `${input.comment.authorName}: ${input.comment.body}`;
  await deliverPush(env, subscriptions, {
    title: `New comment on “${input.artifactTitle}”`,
    body,
    url: pushArtifactCommentPath(input),
    tag: `artifact-comment:${input.comment.id}`,
    threadId: input.threadId,
    workspaceId: input.workspaceId,
    artifactId: input.artifactId,
    commentId: input.comment.id,
    versionId: input.comment.versionId,
  });
};
