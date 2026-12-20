import type {
  IApprovalPolicy,
  IModelId,
  IThinkingLevel,
  IWorkspace,
  IWorkspaceSummary,
} from "../contracts";
import {
  normalizeThinkingLevel,
  parseModelId,
  parseThinkingLevel,
  thinkingLevelsFor,
} from "../model-settings";
import { provisionWorkspaceForAccount } from "../accounts/provision";
import {
  parseApprovalPolicy,
  toWorkspace,
  workspaceImageUrl,
  type IWorkspaceRow,
} from "../db/rows";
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
import { notifyAccount, notifyWorkspace } from "../workspace/notify";

const MAX_NAME_LENGTH = 80;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES: Record<string, true> = {
  "image/png": true,
  "image/jpeg": true,
  "image/webp": true,
  "image/gif": true,
};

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

const announceWorkspaceUpdate = async (
  env: Env,
  workspaceId: string,
  accountId: string,
  workspace: IWorkspace,
) => {
  await notifyWorkspace(env, workspaceId, {
    type: "workspace.updated",
    workspace,
  });
  await notifyAccount(env, accountId, { type: "account.refresh" });
};

const modelDefaultsOf = (row: IWorkspaceRow) => {
  const defaultModelId = parseModelId(row.default_model_id);
  const defaultThinkingLevel = parseThinkingLevel(row.default_thinking_level);
  return {
    ...(defaultModelId ? { defaultModelId } : {}),
    ...(defaultThinkingLevel ? { defaultThinkingLevel } : {}),
  };
};

const summaryOf = (input: {
  id: string;
  accountId: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  approvalPolicy?: IApprovalPolicy;
  defaultModelId?: IModelId;
  defaultThinkingLevel?: IThinkingLevel;
}): IWorkspaceSummary => ({
  id: input.id,
  accountId: input.accountId,
  name: input.name,
  slug: input.slug,
  role: "principal",
  imageUrl: input.imageUrl ?? null,
  approvalPolicy: input.approvalPolicy ?? "destructive",
  ...(input.defaultModelId ? { defaultModelId: input.defaultModelId } : {}),
  ...(input.defaultThinkingLevel
    ? { defaultThinkingLevel: input.defaultThinkingLevel }
    : {}),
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
  await notifyAccount(env, account.id, { type: "account.refresh" });
  return summaryOf({
    id: created.workspaceId,
    accountId: account.id,
    name,
    slug: created.slug,
    imageUrl: null,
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
  const workspace = toWorkspace({ ...access.workspace, name });
  await announceWorkspaceUpdate(
    env,
    workspaceId,
    access.workspace.account_id,
    workspace,
  );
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
    imageUrl: workspaceImageUrl(access.workspace),
    approvalPolicy: parseApprovalPolicy(access.workspace.approval_policy),
    ...modelDefaultsOf(access.workspace),
  });
};
export const setWorkspaceModel = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  input: { modelId: IModelId; thinkingLevel: IThinkingLevel },
): Promise<IWorkspaceSummary> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  if (!thinkingLevelsFor(input.modelId).includes(input.thinkingLevel)) {
    fail("DeepSeek V4 Pro supports high or max thinking level", 400);
  }
  const thinkingLevel = normalizeThinkingLevel(
    input.modelId,
    input.thinkingLevel,
  );
  await env.DB.prepare(
    "UPDATE workspaces SET default_model_id = ?, default_thinking_level = ? WHERE id = ?",
  )
    .bind(input.modelId, thinkingLevel, workspaceId)
    .run();
  const workspace = toWorkspace({
    ...access.workspace,
    default_model_id: input.modelId,
    default_thinking_level: thinkingLevel,
  });
  await announceWorkspaceUpdate(
    env,
    workspaceId,
    access.workspace.account_id,
    workspace,
  );
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "workspace.model_updated",
    data: { workspaceId, modelId: input.modelId, thinkingLevel },
  });
  return summaryOf({
    id: workspaceId,
    accountId: access.workspace.account_id,
    name: access.workspace.name,
    slug: access.workspace.slug,
    imageUrl: workspaceImageUrl(access.workspace),
    approvalPolicy: parseApprovalPolicy(access.workspace.approval_policy),
    defaultModelId: input.modelId,
    defaultThinkingLevel: thinkingLevel,
  });
};

export const setWorkspaceApprovalPolicy = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  rawPolicy: string,
): Promise<IWorkspaceSummary> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const approvalPolicy = parseApprovalPolicy(rawPolicy);
  if (approvalPolicy !== rawPolicy) {
    fail("Invalid approval policy", 400);
  }
  await env.DB.prepare("UPDATE workspaces SET approval_policy = ? WHERE id = ?")
    .bind(approvalPolicy, workspaceId)
    .run();
  const workspace = toWorkspace({
    ...access.workspace,
    approval_policy: approvalPolicy,
  });
  await announceWorkspaceUpdate(
    env,
    workspaceId,
    access.workspace.account_id,
    workspace,
  );
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "workspace.approval_policy_updated",
    data: { workspaceId, approvalPolicy },
  });
  return summaryOf({
    id: workspaceId,
    accountId: access.workspace.account_id,
    name: access.workspace.name,
    slug: access.workspace.slug,
    imageUrl: workspaceImageUrl(access.workspace),
    approvalPolicy,
    ...modelDefaultsOf(access.workspace),
  });
};

const deleteObject = async (env: Env, key: string | null | undefined) => {
  if (key) await env.BUCKET.delete(key).catch(() => undefined);
};

const validateWorkspaceImage = (input: {
  bytes: ArrayBuffer;
  contentType: string;
}) => {
  if (!IMAGE_TYPES[input.contentType]) {
    fail("Image must be PNG, JPEG, WebP, or GIF", 400);
  }
  if (input.bytes.byteLength === 0) fail("Image is empty", 400);
  if (input.bytes.byteLength > MAX_IMAGE_BYTES) {
    fail("Image must be 2 MB or smaller", 413);
  }
};

export const setWorkspaceImage = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  input: { bytes: ArrayBuffer; contentType: string },
): Promise<IWorkspaceSummary> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  validateWorkspaceImage(input);
  const oldKey = access.workspace.image_key ?? null;
  const key = `workspace-images/${workspaceId}/${crypto.randomUUID()}`;
  await env.BUCKET.put(key, input.bytes, {
    httpMetadata: { contentType: input.contentType },
  });
  const updatedAt = Date.now();
  await env.DB.prepare(
    "UPDATE workspaces SET image_key = ?, image_updated_at = ? WHERE id = ?",
  )
    .bind(key, updatedAt, workspaceId)
    .run();
  await deleteObject(env, oldKey);
  const workspace = toWorkspace({
    ...access.workspace,
    image_key: key,
    image_updated_at: updatedAt,
  });
  await announceWorkspaceUpdate(
    env,
    workspaceId,
    access.workspace.account_id,
    workspace,
  );
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "workspace.image_updated",
    data: { workspaceId },
  });
  return summaryOf({
    id: workspaceId,
    accountId: access.workspace.account_id,
    name: access.workspace.name,
    slug: access.workspace.slug,
    imageUrl: workspace.imageUrl,
    approvalPolicy: parseApprovalPolicy(access.workspace.approval_policy),
    ...modelDefaultsOf(access.workspace),
  });
};
export const clearWorkspaceImage = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
): Promise<IWorkspaceSummary> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  await deleteObject(env, access.workspace.image_key);
  await env.DB.prepare(
    "UPDATE workspaces SET image_key = NULL, image_updated_at = NULL WHERE id = ?",
  )
    .bind(workspaceId)
    .run();
  const workspace = toWorkspace({
    ...access.workspace,
    image_key: null,
    image_updated_at: null,
  });
  await announceWorkspaceUpdate(
    env,
    workspaceId,
    access.workspace.account_id,
    workspace,
  );
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "workspace.image_removed",
    data: { workspaceId },
  });
  return summaryOf({
    id: workspaceId,
    accountId: access.workspace.account_id,
    name: access.workspace.name,
    slug: access.workspace.slug,
    imageUrl: null,
    approvalPolicy: parseApprovalPolicy(access.workspace.approval_policy),
    ...modelDefaultsOf(access.workspace),
  });
};
export const getWorkspaceImage = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  const key = access.workspace.image_key;
  if (!key) return fail("Image not found", 404);
  const object = await env.BUCKET.get(key);
  if (!object) return fail("Image not found", 404);
  return object;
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
  await deleteR2Prefix(env.BUCKET, `workspace-images/${workspaceId}/`).catch(
    () => undefined,
  );
};

const deleteWorkspaceSetupRows = async (
  db: D1Database,
  workspaceId: string,
) => {
  await db.batch([
    db
      .prepare("DELETE FROM workspace_style_guides WHERE workspace_id = ?")
      .bind(workspaceId),
    db
      .prepare("DELETE FROM onboarding_profiles WHERE workspace_id = ?")
      .bind(workspaceId),
    db
      .prepare("DELETE FROM workspace_setup_preferences WHERE workspace_id = ?")
      .bind(workspaceId),
  ]);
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
    db
      .prepare(`DELETE FROM thread_plans WHERE thread_id IN (${inThreads})`)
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
  await deleteWorkspaceSetupRows(env.DB, workspaceId);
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
  await notifyWorkspace(env, workspaceId, {
    type: "workspace.deleted",
    workspaceId,
  });
  await notifyAccount(env, access.workspace.account_id, {
    type: "account.refresh",
  });
  return { deleted: true, workspaceId };
};
