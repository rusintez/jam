import type { IWorkspaceSummary } from "../contracts";
import { provisionWorkspaceForAccount } from "../accounts/provision";
import type { Env } from "../env";
import {
  ensurePrincipal,
  fail,
  requireWorkspace,
  writeAudit,
  type IMcpActor,
} from "../mcp/service/core";
import { deleteSprite } from "../sandboxes/client";
import { listWorkspaceSandboxRows } from "../sandboxes/store";
import { notifyWorkspace } from "../workspace/notify";

const MAX_NAME_LENGTH = 80;

export const normalizeWorkspaceName = (raw: string) => {
  const name = raw.trim();
  if (!name) fail("Workspace name is required");
  if (name.length > MAX_NAME_LENGTH) {
    fail(`Workspace name must be ${MAX_NAME_LENGTH} characters or fewer`);
  }
  return name;
};

const nameTaken = async (
  env: Env,
  accountId: string,
  name: string,
  exceptId?: string,
) => {
  const row = await env.DB.prepare(
    `SELECT id FROM workspaces
     WHERE account_id = ? AND lower(name) = lower(?) AND (? IS NULL OR id != ?)
     LIMIT 1`,
  )
    .bind(accountId, name, exceptId ?? null, exceptId ?? null)
    .first<{ id: string }>();
  return Boolean(row);
};

const requirePrincipalAccount = async (env: Env, userId: string) => {
  const account = await env.DB.prepare(
    "SELECT id FROM accounts WHERE principal_user_id = ? ORDER BY created_at ASC LIMIT 1",
  )
    .bind(userId)
    .first<{ id: string }>();
  if (!account) {
    return fail("Only the account principal can manage workspaces", 403);
  }
  return account;
};

const summaryOf = (input: {
  id: string;
  accountId: string;
  name: string;
  slug: string;
}): IWorkspaceSummary => ({
  id: input.id,
  accountId: input.accountId,
  name: input.name,
  slug: input.slug,
  role: "principal",
});

export const createWorkspace = async (
  env: Env,
  actor: IMcpActor,
  rawName: string,
): Promise<IWorkspaceSummary> => {
  const account = await requirePrincipalAccount(env, actor.id);
  const name = normalizeWorkspaceName(rawName);
  if (await nameTaken(env, account.id, name)) {
    fail("A workspace with that name already exists", 409);
  }
  const created = await provisionWorkspaceForAccount(env, {
    accountId: account.id,
    userId: actor.id,
    name,
  });
  await writeAudit(env, actor, {
    workspaceId: created.workspaceId,
    accountId: account.id,
    kind: "workspace.created",
    data: { workspaceId: created.workspaceId, name },
  });
  return summaryOf({
    id: created.workspaceId,
    accountId: account.id,
    name,
    slug: created.slug,
  });
};

export const renameWorkspace = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  rawName: string,
): Promise<IWorkspaceSummary> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const name = normalizeWorkspaceName(rawName);
  if (await nameTaken(env, access.workspace.account_id, name, workspaceId)) {
    fail("A workspace with that name already exists", 409);
  }
  await env.DB.prepare("UPDATE workspaces SET name = ? WHERE id = ?")
    .bind(name, workspaceId)
    .run();
  await notifyWorkspace(env, workspaceId, { type: "workspace.refresh" });
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "workspace.renamed",
    data: { workspaceId, name },
  });
  return summaryOf({
    id: workspaceId,
    accountId: access.workspace.account_id,
    name,
    slug: access.workspace.slug,
  });
};

const deleteR2Prefix = async (bucket: R2Bucket, prefix: string) => {
  let cursor: string | undefined;
  do {
    const listed = await bucket.list({ prefix, cursor });
    if (listed.objects.length > 0) {
      await bucket.delete(listed.objects.map(object => object.key));
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
};

const deleteWorkspaceObjects = async (env: Env, workspaceId: string) => {
  await deleteR2Prefix(env.BUCKET, `artifacts/${workspaceId}/`).catch(
    () => undefined,
  );
  await deleteR2Prefix(env.BUCKET, `thread-files/${workspaceId}/`).catch(
    () => undefined,
  );
};

const deleteWorkspaceRows = async (db: D1Database, workspaceId: string) => {
  const inThreads = `SELECT id FROM threads WHERE workspace_id = ?`;
  await db.batch([
    db
      .prepare("DELETE FROM thread_files WHERE workspace_id = ?")
      .bind(workspaceId),
    db
      .prepare("DELETE FROM artifact_comments WHERE workspace_id = ?")
      .bind(workspaceId),
    db
      .prepare("DELETE FROM artifact_versions WHERE workspace_id = ?")
      .bind(workspaceId),
    db
      .prepare("DELETE FROM artifacts WHERE workspace_id = ?")
      .bind(workspaceId),
    db.prepare("DELETE FROM sites WHERE workspace_id = ?").bind(workspaceId),
    db
      .prepare("DELETE FROM sandbox_portals WHERE workspace_id = ?")
      .bind(workspaceId),
    db
      .prepare("DELETE FROM project_style_guides WHERE workspace_id = ?")
      .bind(workspaceId),
    db
      .prepare(
        `DELETE FROM thread_resource_links
         WHERE thread_id IN (${inThreads})
            OR resource_id IN (SELECT id FROM resources WHERE workspace_id = ?)`,
      )
      .bind(workspaceId, workspaceId),
    db.prepare("DELETE FROM invites WHERE workspace_id = ?").bind(workspaceId),
    db
      .prepare(`DELETE FROM thread_members WHERE thread_id IN (${inThreads})`)
      .bind(workspaceId),
    db.prepare("DELETE FROM threads WHERE workspace_id = ?").bind(workspaceId),
    db.prepare("DELETE FROM projects WHERE workspace_id = ?").bind(workspaceId),
    db
      .prepare("DELETE FROM sandbox_desktops WHERE workspace_id = ?")
      .bind(workspaceId),
    db
      .prepare("DELETE FROM resources WHERE workspace_id = ?")
      .bind(workspaceId),
    db
      .prepare("DELETE FROM computers WHERE workspace_id = ?")
      .bind(workspaceId),
    db.prepare("DELETE FROM workspaces WHERE id = ?").bind(workspaceId),
  ]);
};

export const deleteWorkspace = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const count = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM workspaces WHERE account_id = ?",
  )
    .bind(access.workspace.account_id)
    .first<{ total: number }>();
  if ((count?.total ?? 0) <= 1) {
    fail("At least one workspace is required", 409);
  }
  const sandboxes = await listWorkspaceSandboxRows(env.DB, workspaceId);
  await deleteWorkspaceObjects(env, workspaceId);
  await deleteWorkspaceRows(env.DB, workspaceId);
  await Promise.all(
    sandboxes.map(row => deleteSprite(env, workspaceId, row.id)),
  );
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "workspace.deleted",
    data: { workspaceId, name: access.workspace.name },
  });
  return { deleted: true, workspaceId };
};
