import { zResourceKind, type IResourceLinkAccess } from "../../contracts";
import type { Env } from "../../env";
import { notifyWorkspace } from "../../workspace/notify";
import { ensureSandbox } from "../../sandboxes/client";
import {
  createSandboxRecord,
  deleteSandboxRecord,
  listWorkspaceSandboxRows,
  toSandboxSummary,
  updateSandboxStatus,
} from "../../sandboxes/store";
import {
  ensurePrincipal,
  ensureThreadPrincipal,
  requireThread,
  requireWorkspace,
  writeAudit,
  type IMcpActor,
} from "./core";

type IResourceDbRow = {
  id: string;
  workspace_id: string;
  kind: string;
  name: string;
  config_json: string;
  owner_user_id: string;
  created_at: number;
};

const cleanName = (name: string) => {
  const clean = name.trim();
  if (!clean) throw new Error("Name is required");
  return clean;
};

const resourceForWorkspace = async (
  env: Env,
  workspaceId: string,
  resourceId: string,
) => {
  const row = await env.DB.prepare(
    "SELECT * FROM resources WHERE id = ? AND workspace_id = ?",
  )
    .bind(resourceId, workspaceId)
    .first<IResourceDbRow>();
  if (!row) throw new Error("Resource not found in workspace");
  return row;
};

export const createResource = async (
  env: Env,
  actor: IMcpActor,
  input: {
    workspaceId: string;
    kind: string;
    name: string;
    config?: Record<string, unknown>;
  },
) => {
  const access = await requireWorkspace(env, actor, input.workspaceId);
  ensurePrincipal(access);
  const kind = zResourceKind.safeParse(input.kind);
  if (!kind.success) throw new Error("Invalid resource kind");
  if (kind.data === "sandbox") {
    throw new Error("Use create_sandbox to create sandbox resources");
  }
  const id = `res-${crypto.randomUUID()}`;
  const createdAt = Date.now();
  const name = cleanName(input.name);
  const config = input.config ?? {};
  await env.DB.prepare(
    `INSERT INTO resources (id, workspace_id, kind, name, config_json, owner_user_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      input.workspaceId,
      kind.data,
      name,
      JSON.stringify(config),
      actor.id,
      createdAt,
    )
    .run();
  await writeAudit(env, actor, {
    workspaceId: input.workspaceId,
    accountId: access.workspace.account_id,
    kind: "resource.created",
    data: { resourceId: id, kind: kind.data, name },
  });
  return {
    id,
    workspaceId: input.workspaceId,
    kind: kind.data,
    name,
    ownerUserId: actor.id,
    createdAt,
  };
};

export const updateResource = async (
  env: Env,
  actor: IMcpActor,
  input: {
    workspaceId: string;
    resourceId: string;
    name?: string;
    config?: Record<string, unknown>;
  },
) => {
  const access = await requireWorkspace(env, actor, input.workspaceId);
  ensurePrincipal(access);
  const row = await resourceForWorkspace(
    env,
    input.workspaceId,
    input.resourceId,
  );
  const name = input.name === undefined ? row.name : cleanName(input.name);
  const config =
    input.config === undefined ? row.config_json : JSON.stringify(input.config);
  await env.DB.prepare(
    "UPDATE resources SET name = ?, config_json = ? WHERE id = ?",
  )
    .bind(name, config, row.id)
    .run();
  if (row.kind === "sandbox") {
    await env.DB.prepare("UPDATE computers SET name = ? WHERE id = ?")
      .bind(name, row.id)
      .run();
  }
  await notifyWorkspace(env, input.workspaceId, { type: "workspace.refresh" });
  await writeAudit(env, actor, {
    workspaceId: input.workspaceId,
    accountId: access.workspace.account_id,
    kind: "resource.updated",
    data: { resourceId: row.id, name },
  });
  return { id: row.id, workspaceId: input.workspaceId, kind: row.kind, name };
};

export const deleteResource = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  resourceId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const row = await resourceForWorkspace(env, workspaceId, resourceId);
  if (row.kind === "sandbox") {
    throw new Error("Sandboxes are managed through sandbox controls");
  }
  await env.DB.batch([
    env.DB.prepare(
      "DELETE FROM thread_resource_links WHERE resource_id = ?",
    ).bind(resourceId),
    env.DB.prepare("DELETE FROM resources WHERE id = ?").bind(resourceId),
  ]);
  await notifyWorkspace(env, workspaceId, { type: "workspace.refresh" });
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "resource.deleted",
    data: { resourceId, name: row.name },
  });
  return { deleted: true, resourceId };
};

const linkAccessFor = (
  row: IResourceDbRow,
  access?: Partial<IResourceLinkAccess>,
): IResourceLinkAccess => ({
  inspect: access?.inspect ?? true,
  use: access?.use ?? true,
  write: access?.write ?? row.kind === "sandbox",
});

const requireLinkThread = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
) => {
  const threadAccess = await requireThread(env, actor, threadId);
  ensureThreadPrincipal(threadAccess);
  if (threadAccess.thread.kind !== "thread" || threadAccess.thread.read_only) {
    throw new Error("Thread is read-only");
  }
  return threadAccess;
};

export const linkResourceToThread = async (
  env: Env,
  actor: IMcpActor,
  input: {
    threadId: string;
    resourceId: string;
    access?: Partial<IResourceLinkAccess>;
  },
) => {
  const threadAccess = await requireLinkThread(env, actor, input.threadId);
  const row = await resourceForWorkspace(
    env,
    threadAccess.thread.workspace_id,
    input.resourceId,
  );
  const linkAccess = linkAccessFor(row, input.access);
  await env.DB.prepare(
    `INSERT OR REPLACE INTO thread_resource_links
      (thread_id, resource_id, access_json, added_by, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(
      input.threadId,
      input.resourceId,
      JSON.stringify(linkAccess),
      actor.id,
      Date.now(),
    )
    .run();
  await writeAudit(env, actor, {
    workspaceId: threadAccess.thread.workspace_id,
    accountId: threadAccess.workspace.account_id,
    threadId: input.threadId,
    kind: "thread.resource_linked",
    data: {
      resourceId: input.resourceId,
      kind: row.kind,
      name: row.name,
      access: linkAccess,
    },
  });
  return {
    linked: true,
    threadId: input.threadId,
    resourceId: input.resourceId,
    access: linkAccess,
  };
};

export const unlinkResourceFromThread = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
  resourceId: string,
) => {
  const threadAccess = await requireThread(env, actor, threadId);
  ensureThreadPrincipal(threadAccess);
  const result = await env.DB.prepare(
    "DELETE FROM thread_resource_links WHERE thread_id = ? AND resource_id = ?",
  )
    .bind(threadId, resourceId)
    .run();
  await writeAudit(env, actor, {
    workspaceId: threadAccess.thread.workspace_id,
    accountId: threadAccess.workspace.account_id,
    threadId,
    kind: "thread.resource_unlinked",
    data: { resourceId },
  });
  return { unlinked: result.meta.changes > 0, threadId, resourceId };
};

export const createSandbox = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  name: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const clean = cleanName(name);
  const existing = await listWorkspaceSandboxRows(env.DB, workspaceId);
  if (existing.some(row => row.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error("A sandbox with that name already exists");
  }
  const row = await createSandboxRecord(env.DB, {
    workspaceId,
    ownerUserId: actor.id,
    name: clean,
    isDefault: existing.length === 0,
  });
  try {
    const info = await ensureSandbox(env, workspaceId, row.id);
    await updateSandboxStatus(env.DB, row.id, info.status || "cold");
    await writeAudit(env, actor, {
      workspaceId,
      accountId: access.workspace.account_id,
      kind: "sandbox.created",
      data: { sandboxId: row.id, name: clean },
    });
    await notifyWorkspace(env, workspaceId, { type: "workspace.refresh" });
    return toSandboxSummary({ ...row, status: info.status || "cold" });
  } catch {
    await deleteSandboxRecord(env.DB, row.id).catch(() => undefined);
    throw new Error("Could not provision sandbox");
  }
};

export const renameWorkspace = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  name: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const clean = cleanName(name);
  await env.DB.prepare("UPDATE workspaces SET name = ? WHERE id = ?")
    .bind(clean, workspaceId)
    .run();
  await notifyWorkspace(env, workspaceId, { type: "workspace.refresh" });
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "workspace.renamed",
    data: { name: clean },
  });
  return { id: workspaceId, name: clean };
};
