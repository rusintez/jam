import type { IUserRow } from "../db/rows";
import type { Env } from "../env";
import { getAccountForUser } from "../db/workspaces";
import {
  createSandboxRecord,
  ensureWorkspaceSandbox,
  linkSandboxToThread,
} from "../sandboxes/store";

export type IProvisionedWorkspace = {
  accountId: string;
  workspaceId: string;
  sandboxId: string;
};

const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

const ensureCosThread = async (
  env: Env,
  workspaceId: string,
  userId: string,
  sandboxId: string,
) => {
  const existing = await env.DB.prepare(
    "SELECT id FROM threads WHERE workspace_id = ? AND kind = 'cos' LIMIT 1",
  )
    .bind(workspaceId)
    .first<{ id: string }>();
  const cosId = existing?.id ?? newId("cos");
  if (!existing) {
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO threads (id, workspace_id, project_id, kind, title, read_only, created_by, last_message_at, last_summary, last_author_name, created_at)
       VALUES (?, ?, NULL, 'cos', 'Chief of Staff', 0, ?, NULL, NULL, NULL, ?)`,
    )
      .bind(cosId, workspaceId, userId, now)
      .run();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO thread_members (thread_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)",
    )
      .bind(cosId, userId, now)
      .run();
  }
  await linkSandboxToThread(env.DB, cosId, sandboxId, userId);
};

export const provisionWorkspaceForAccount = async (
  env: Env,
  input: { accountId: string; userId: string; name: string },
) => {
  const workspaceId = newId("ws");
  const slug = `workspace-${workspaceId.slice(-8)}`;
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO workspaces (id, account_id, name, slug, created_at) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(workspaceId, input.accountId, input.name, slug, now)
    .run();
  const sandbox = await createSandboxRecord(env.DB, {
    workspaceId,
    ownerUserId: input.userId,
    name: "Workspace",
    isDefault: true,
  });
  await ensureCosThread(env, workspaceId, input.userId, sandbox.id);
  return {
    accountId: input.accountId,
    workspaceId,
    sandboxId: sandbox.id,
    name: input.name,
    slug,
  };
};

const provisionExistingAccount = async (
  env: Env,
  user: IUserRow,
): Promise<IProvisionedWorkspace> => {
  const account = await getAccountForUser(env.DB, user.id);
  if (!account) return provisionNewAccount(env, user);
  let workspace = await env.DB.prepare(
    "SELECT id FROM workspaces WHERE account_id = ? ORDER BY created_at ASC LIMIT 1",
  )
    .bind(account.id)
    .first<{ id: string }>();
  if (!workspace) {
    const workspaceId = newId("ws");
    await env.DB.prepare(
      "INSERT INTO workspaces (id, account_id, name, slug, created_at) VALUES (?, ?, 'Personal', ?, ?)",
    )
      .bind(
        workspaceId,
        account.id,
        `personal-${crypto.randomUUID().slice(0, 8)}`,
        Date.now(),
      )
      .run();
    workspace = { id: workspaceId };
  }
  const sandbox = await ensureWorkspaceSandbox(env.DB, workspace.id, user.id);
  await ensureCosThread(env, workspace.id, user.id, sandbox.id);
  return {
    accountId: account.id,
    workspaceId: workspace.id,
    sandboxId: sandbox.id,
  };
};

const provisionNewAccount = async (
  env: Env,
  user: IUserRow,
): Promise<IProvisionedWorkspace> => {
  const now = Date.now();
  const accountId = newId("acc");
  const workspaceId = newId("ws");
  const sandboxId = `sb-${crypto.randomUUID().slice(0, 8)}`;
  const ownerName = user.name.trim() || user.email.split("@")[0] || "Personal";
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO accounts (id, principal_user_id, name, plan, seat_limit, created_at) VALUES (?, ?, ?, 'free', 5, ?)",
    ).bind(accountId, user.id, `${ownerName}'s account`, now),
    env.DB.prepare(
      "INSERT INTO account_members (account_id, user_id, role, created_at) VALUES (?, ?, 'principal', ?)",
    ).bind(accountId, user.id, now),
    env.DB.prepare(
      "INSERT INTO workspaces (id, account_id, name, slug, created_at) VALUES (?, ?, ?, ?, ?)",
    ).bind(
      workspaceId,
      accountId,
      `${ownerName}'s workspace`,
      `workspace-${accountId.slice(-8)}`,
      now,
    ),
  ]);
  await createSandboxRecord(env.DB, {
    id: sandboxId,
    workspaceId,
    ownerUserId: user.id,
    name: "Workspace",
    isDefault: true,
  });
  await ensureCosThread(env, workspaceId, user.id, sandboxId);
  return { accountId, workspaceId, sandboxId };
};

export const ensureUserProvisioned = async (
  env: Env,
  user: IUserRow,
): Promise<IProvisionedWorkspace> => {
  const existing = await env.DB.prepare(
    "SELECT id FROM accounts WHERE principal_user_id = ? LIMIT 1",
  )
    .bind(user.id)
    .first<{ id: string }>();
  if (existing) return provisionExistingAccount(env, user);
  const membership = await env.DB.prepare(
    "SELECT 1 AS ok FROM account_members WHERE user_id = ? LIMIT 1",
  )
    .bind(user.id)
    .first<{ ok: number }>();
  if (membership) {
    const account = await getAccountForUser(env.DB, user.id);
    if (account) return provisionExistingAccount(env, user);
  }
  return provisionNewAccount(env, user);
};
