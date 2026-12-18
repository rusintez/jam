import { Hono, type Context } from "hono";
import {
  zInviteAcceptResult,
  zInvitePreview,
  type IInviteAcceptResult,
  type IInviteKind,
  type IInvitePreview,
} from "../contracts";
import { authMiddleware } from "../auth/middleware";
import { hashToken } from "../auth/session";
import type { AppEnv } from "../env";
import { getThreadSummary } from "../db/threads";
import { inviteAllowsUser, inviteStatusOf } from "../invites/policy";
import { appendThreadNotice } from "../thread/notices";
import { notifyAccount, notifyWorkspace } from "../workspace/notify";

type IInviteRow = {
  id: string;
  account_id: string;
  workspace_id: string;
  thread_id: string;
  email: string;
  role: string;
  kind: IInviteKind;
  token_hash: string;
  invited_by: string;
  expires_at: number;
  accepted_at: number | null;
  thread_title: string;
  workspace_name: string;
  inviter_name: string | null;
};

type InviteContext = Context<AppEnv>;

const findInvite = async (db: D1Database, token: string) => {
  const tokenHash = await hashToken(token);
  return db
    .prepare(
      `SELECT i.*, t.title AS thread_title, w.name AS workspace_name,
              u.name AS inviter_name
       FROM invites i
       JOIN threads t ON t.id = i.thread_id
       JOIN workspaces w ON w.id = i.workspace_id
       LEFT JOIN users u ON u.id = i.invited_by
       WHERE i.token_hash = ?`,
    )
    .bind(tokenHash)
    .first<IInviteRow>();
};

const previewOf = (invite: IInviteRow): IInvitePreview => ({
  status: inviteStatusOf(
    {
      kind: invite.kind,
      email: invite.email,
      acceptedAt: invite.accepted_at,
      expiresAt: invite.expires_at,
    },
    Date.now(),
  ),
  kind: invite.kind,
  email: invite.kind === "link" ? null : invite.email,
  threadTitle: invite.thread_title,
  workspaceName: invite.workspace_name,
  inviterName: invite.inviter_name ?? "A teammate",
});

const preview = async (c: InviteContext) => {
  const invite = await findInvite(c.env.DB, c.req.param("token") ?? "");
  if (!invite) return c.json({ error: "Invite not found" }, 404);
  return c.json(zInvitePreview.parse(previewOf(invite)));
};

const grantMembership = async (
  env: AppEnv["Bindings"],
  invite: IInviteRow,
  user: { id: string },
) => {
  const existing = await env.DB.prepare(
    "SELECT 1 AS ok FROM thread_members WHERE thread_id = ? AND user_id = ?",
  )
    .bind(invite.thread_id, user.id)
    .first<{ ok: number }>();
  const now = Date.now();
  const statements = [
    env.DB.prepare(
      "INSERT OR IGNORE INTO account_members (account_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)",
    ).bind(invite.account_id, user.id, now),
    env.DB.prepare(
      "INSERT OR IGNORE INTO thread_members (thread_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)",
    ).bind(invite.thread_id, user.id, now),
  ];
  if (invite.kind === "email") {
    statements.push(
      env.DB.prepare("UPDATE invites SET accepted_at = ? WHERE id = ?").bind(
        now,
        invite.id,
      ),
    );
  }
  await env.DB.batch(statements);
  return Boolean(existing);
};

const announceInviteAccepted = async (
  env: AppEnv["Bindings"],
  invite: IInviteRow,
  user: { name: string },
  existingMember: boolean,
) => {
  const summary = await getThreadSummary(env.DB, invite.thread_id);
  if (summary) {
    await notifyWorkspace(env, invite.workspace_id, {
      type: "thread.updated",
      thread: summary,
    });
  }
  await notifyAccount(env, invite.account_id, { type: "account.refresh" });
  if (!existingMember) {
    await appendThreadNotice(env, invite.thread_id, {
      event: "member.joined",
      text: `${user.name} joined this thread`,
    });
  }
};

const accept = async (c: InviteContext) => {
  const invite = await findInvite(c.env.DB, c.req.param("token") ?? "");
  if (!invite) return c.json({ error: "Invite not found" }, 404);
  const status = previewOf(invite).status;
  if (status === "accepted")
    return c.json({ error: "Invite already accepted" }, 409);
  if (status === "expired") return c.json({ error: "Invite has expired" }, 410);
  const user = c.get("user");
  if (!inviteAllowsUser(invite, user.email)) {
    return c.json(
      { error: `Sign in as ${invite.email} to accept this invite` },
      403,
    );
  }
  const existingMember = await grantMembership(c.env, invite, user);
  await announceInviteAccepted(c.env, invite, user, existingMember);
  const result: IInviteAcceptResult = zInviteAcceptResult.parse({
    threadId: invite.thread_id,
    workspaceId: invite.workspace_id,
    threadTitle: invite.thread_title,
  });
  return c.json(result);
};

const invites = new Hono<AppEnv>()
  .get("/:token", preview)
  .post("/:token/accept", authMiddleware, accept);

export { invites };
