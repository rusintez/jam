import { createSessionToken, hashToken } from "../../auth/session";
import type { Env } from "../../env";
import { getUserById } from "../../db/workspaces";
import { getThreadSummary } from "../../db/threads";
import { notifyAccount, notifyWorkspace } from "../../workspace/notify";
import { notifyThreadAccess } from "../../push/store";
import { appendThreadNotice, appendThreadNotices } from "../../thread/notices";
import {
  authOrigin,
  ensureThreadPrincipal,
  requireThread,
  requireWorkspace,
  ensurePrincipal,
  writeAudit,
  type IMcpActor,
} from "./core";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const accountPrincipalId = async (env: Env, accountId: string) => {
  const row = await env.DB.prepare(
    "SELECT principal_user_id FROM accounts WHERE id = ?",
  )
    .bind(accountId)
    .first<{ principal_user_id: string }>();
  if (!row) throw new Error("Account not found");
  return row.principal_user_id;
};

const invitableThread = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
) => {
  const access = await requireThread(env, actor, threadId);
  ensureThreadPrincipal(access);
  if (access.thread.kind !== "thread" || access.thread.read_only) {
    throw new Error("Invites are only available on writable threads");
  }
  return access;
};

const recordInviteCreated = async (
  env: Env,
  actor: IMcpActor,
  input: {
    workspaceId: string;
    accountId: string;
    threadId: string;
    inviteId: string;
    kind: "email" | "link";
    email: string | null;
    expiresAt: number;
  },
) => {
  await writeAudit(env, actor, {
    workspaceId: input.workspaceId,
    accountId: input.accountId,
    threadId: input.threadId,
    kind: "invite.created",
    data: { inviteId: input.inviteId, kind: input.kind, email: input.email },
  });
  await notifyWorkspace(env, input.workspaceId, {
    type: "invite.created",
    inviteId: input.inviteId,
    threadId: input.threadId,
    kind: input.kind,
    expiresAt: input.expiresAt,
  });
  await appendThreadNotice(env, input.threadId, {
    event: "invite.created",
    text:
      input.kind === "link"
        ? `${actor.name} created an invite link for this thread`
        : `${actor.name} invited someone to this thread`,
  });
};

const cleanInviteEmail = async (
  env: Env,
  threadId: string,
  rawEmail: string,
) => {
  const clean = rawEmail.trim().toLowerCase();
  if (!emailPattern.test(clean)) throw new Error("Invalid email address");
  const existing = await env.DB.prepare(
    `SELECT 1 AS found FROM thread_members tm JOIN users u ON u.id = tm.user_id
     WHERE tm.thread_id = ? AND lower(u.email) = ? LIMIT 1`,
  )
    .bind(threadId, clean)
    .first();
  if (existing)
    throw new Error("That person is already a member of this thread");
  return clean;
};

export const createInvite = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
  email?: string | null,
) => {
  const access = await invitableThread(env, actor, threadId);
  const trimmed = email?.trim() ?? "";
  const clean = trimmed ? await cleanInviteEmail(env, threadId, trimmed) : null;
  const kind = clean ? "email" : "link";
  const id = `inv-${crypto.randomUUID()}`;
  const token = createSessionToken();
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  await env.DB.prepare(
    `INSERT INTO invites (id, account_id, workspace_id, thread_id, email, role, token_hash, invited_by, expires_at, accepted_at, kind)
     VALUES (?, ?, ?, ?, ?, 'member', ?, ?, ?, NULL, ?)`,
  )
    .bind(
      id,
      access.workspace.account_id,
      access.thread.workspace_id,
      threadId,
      clean ?? "",
      await hashToken(token),
      actor.id,
      expiresAt,
      kind,
    )
    .run();
  await recordInviteCreated(env, actor, {
    workspaceId: access.thread.workspace_id,
    accountId: access.workspace.account_id,
    threadId,
    inviteId: id,
    kind,
    email: clean,
    expiresAt,
  });
  return {
    id,
    threadId,
    kind,
    email: clean,
    status: "pending" as const,
    expiresAt,
    acceptUrl: `${authOrigin(env)}/invite/${token}`,
  };
};

export const revokeInvite = async (
  env: Env,
  actor: IMcpActor,
  inviteId: string,
) => {
  const invite = await env.DB.prepare(
    "SELECT id, workspace_id, thread_id, email, kind, accepted_at FROM invites WHERE id = ?",
  )
    .bind(inviteId)
    .first<{
      id: string;
      workspace_id: string;
      thread_id: string;
      email: string;
      kind: string;
      accepted_at: number | null;
    }>();
  if (!invite) throw new Error("Invite not found");
  const access = await requireWorkspace(env, actor, invite.workspace_id);
  ensurePrincipal(access);
  if (invite.kind === "email" && invite.accepted_at) {
    throw new Error("Invite was already accepted");
  }
  await env.DB.prepare("DELETE FROM invites WHERE id = ?").bind(inviteId).run();
  await writeAudit(env, actor, {
    workspaceId: invite.workspace_id,
    accountId: access.workspace.account_id,
    threadId: invite.thread_id,
    kind: "invite.revoked",
    data: {
      inviteId,
      kind: invite.kind,
      email: invite.kind === "link" ? null : invite.email,
    },
  });
  await notifyWorkspace(env, invite.workspace_id, {
    type: "invite.revoked",
    inviteId,
  });
  await appendThreadNotice(env, invite.thread_id, {
    event: "invite.revoked",
    text: `${actor.name} revoked an invite for this thread`,
  });
  return { revoked: true, inviteId };
};

const requireAccountMember = async (
  env: Env,
  accountId: string,
  userId: string,
) => {
  const target = await getUserById(env.DB, userId);
  if (!target) throw new Error("Teammate not found");
  const member = await env.DB.prepare(
    "SELECT 1 AS ok FROM account_members WHERE account_id = ? AND user_id = ?",
  )
    .bind(accountId, userId)
    .first<{ ok: number }>();
  if (!member) {
    throw new Error(
      "That person is not a workspace member yet. Invite them by email first.",
    );
  }
  return target;
};

const ensureThreadMember = async (
  env: Env,
  threadId: string,
  userId: string,
) => {
  const existing = await env.DB.prepare(
    "SELECT 1 AS ok FROM thread_members WHERE thread_id = ? AND user_id = ?",
  )
    .bind(threadId, userId)
    .first<{ ok: number }>();
  if (existing)
    throw new Error("That person already has access to this thread");
};

const announceThreadAccess = async (
  env: Env,
  access: Awaited<ReturnType<typeof invitableThread>>,
  actor: IMcpActor,
  threadId: string,
  userId: string,
  target: { name: string; email: string },
) => {
  const summary = await getThreadSummary(env.DB, threadId);
  if (summary) {
    await notifyWorkspace(env, access.thread.workspace_id, {
      type: "thread.updated",
      thread: summary,
    });
  }
  await notifyAccount(env, access.workspace.account_id, {
    type: "account.refresh",
  });
  await notifyThreadAccess(env, {
    thread: access.thread,
    userId,
    actorName: actor.name,
  }).catch(error => console.error("thread access push failed", error));
  await writeAudit(env, actor, {
    workspaceId: access.thread.workspace_id,
    accountId: access.workspace.account_id,
    threadId,
    kind: "thread.member_added",
    data: { userId, email: target.email },
  });
  await appendThreadNotice(env, threadId, {
    event: "member.added",
    text: `${actor.name} added ${target.name} to this thread`,
  });
};

export const addThreadMember = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
  userId: string,
) => {
  const access = await invitableThread(env, actor, threadId);
  const target = await requireAccountMember(
    env,
    access.workspace.account_id,
    userId,
  );
  await ensureThreadMember(env, threadId, userId);
  await env.DB.prepare(
    "INSERT INTO thread_members (thread_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)",
  )
    .bind(threadId, userId, Date.now())
    .run();
  await announceThreadAccess(env, access, actor, threadId, userId, target);
  return { added: true, threadId, userId };
};

export const removeThreadMember = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
  userId: string,
) => {
  const access = await requireThread(env, actor, threadId);
  ensureThreadPrincipal(access);
  const principal = await accountPrincipalId(env, access.workspace.account_id);
  if (userId === principal)
    throw new Error("Cannot remove the account principal");
  const target = await getUserById(env.DB, userId);
  if (!target) throw new Error("Teammate not found");
  const result = await env.DB.prepare(
    "DELETE FROM thread_members WHERE thread_id = ? AND user_id = ?",
  )
    .bind(threadId, userId)
    .run();
  const summary = await getThreadSummary(env.DB, threadId);
  if (summary) {
    await notifyWorkspace(env, access.thread.workspace_id, {
      type: "thread.updated",
      thread: summary,
    });
  }
  await notifyAccount(env, access.workspace.account_id, {
    type: "account.refresh",
  });
  await writeAudit(env, actor, {
    workspaceId: access.thread.workspace_id,
    accountId: access.workspace.account_id,
    threadId,
    kind: "thread.member_removed",
    data: { userId, email: target.email },
  });
  if (result.meta.changes > 0) {
    await appendThreadNotice(env, threadId, {
      event: "member.removed",
      text: `${actor.name} removed ${target.name} from this thread`,
    });
  }
  return { removed: result.meta.changes > 0, threadId, userId };
};

const memberThreadsOf = async (env: Env, accountId: string, userId: string) =>
  env.DB.prepare(
    `SELECT DISTINCT tm.thread_id AS thread_id, t.workspace_id AS workspace_id
     FROM thread_members tm
     JOIN threads t ON t.id = tm.thread_id
     JOIN workspaces w ON w.id = t.workspace_id
     WHERE tm.user_id = ? AND w.account_id = ?`,
  )
    .bind(userId, accountId)
    .all<{ thread_id: string; workspace_id: string }>();

const removeAccountMemberRows = async (
  env: Env,
  accountId: string,
  userId: string,
) => {
  const result = await env.DB.prepare(
    "DELETE FROM account_members WHERE account_id = ? AND user_id = ?",
  )
    .bind(accountId, userId)
    .run();
  await env.DB.prepare(
    `DELETE FROM thread_members WHERE user_id = ? AND thread_id IN (
       SELECT t.id FROM threads t JOIN workspaces w ON w.id = t.workspace_id WHERE w.account_id = ?
     )`,
  )
    .bind(userId, accountId)
    .run();
  return result;
};

export const removeWorkspaceMember = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  userId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const accountId = access.workspace.account_id;
  const principal = await accountPrincipalId(env, accountId);
  if (userId === principal)
    throw new Error("Cannot remove the account principal");
  const target = await getUserById(env.DB, userId);
  if (!target) throw new Error("Teammate not found");
  const affected = await memberThreadsOf(env, accountId, userId);
  const result = await removeAccountMemberRows(env, accountId, userId);
  await writeAudit(env, actor, {
    workspaceId,
    accountId,
    kind: "account.member_removed",
    data: { userId, email: target.email },
  });
  for (const row of affected.results) {
    const summary = await getThreadSummary(env.DB, row.thread_id);
    if (summary) {
      await notifyWorkspace(env, row.workspace_id, {
        type: "thread.updated",
        thread: summary,
      });
    }
  }
  await appendThreadNotices(
    env,
    affected.results.map(row => row.thread_id),
    {
      event: "member.removed",
      text: `${actor.name} removed ${target.name} from the workspace`,
    },
  );
  await notifyWorkspace(env, workspaceId, { type: "team.changed" });
  await notifyAccount(env, accountId, { type: "account.refresh" });
  return { removed: result.meta.changes > 0, userId };
};
