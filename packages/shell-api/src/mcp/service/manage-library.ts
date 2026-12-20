import {
  zResourceKind,
  type IResource,
  type IResourceKind,
  type IResourceLinkAccess,
} from "../../contracts";
import { getResourceLinks } from "../../db/threads";
import type { Env } from "../../env";
import {
  appendThreadNotice,
  resourceNoticeText,
  type INoticeInput,
} from "../../thread/notices";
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
  archived_at?: number | null;
  created_at: number;
};

const cleanName = (name: string) => {
  const clean = name.trim();
  if (!clean) throw new Error("Name is required");
  return clean;
};

const toResource = (row: {
  id: string;
  workspace_id: string;
  kind: string;
  name: string;
  owner_user_id: string;
  archived_at?: number | null;
  created_at: number;
}): IResource => ({
  id: row.id,
  workspaceId: row.workspace_id,
  kind: row.kind as IResourceKind,
  name: row.name,
  ownerUserId: row.owner_user_id,
  ...(row.archived_at ? { archivedAt: row.archived_at } : {}),
  createdAt: row.created_at,
});

const publishThreadResources = async (env: Env, threadId: string) => {
  const resourceLinks = await getResourceLinks(env.DB, threadId);
  try {
    const stub = env.THREAD.get(env.THREAD.idFromName(`thread:${threadId}`));
    await stub.fetch("https://thread.internal/events", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-shell-thread-id": threadId,
      },
      body: JSON.stringify({ type: "thread.resources.updated", resourceLinks }),
    });
  } catch (error) {
    console.error("thread resource broadcast failed", error);
  }
};

const linkedThreadIdsForResource = async (env: Env, resourceId: string) => {
  const rows = await env.DB.prepare(
    "SELECT DISTINCT thread_id FROM thread_resource_links WHERE resource_id = ?",
  )
    .bind(resourceId)
    .all<{ thread_id: string }>();
  return rows.results.map(row => row.thread_id);
};

const refreshLinkedThreads = async (
  env: Env,
  threadIds: readonly string[],
  notice: INoticeInput,
) => {
  await Promise.all(
    threadIds.map(async threadId => {
      await publishThreadResources(env, threadId);
      await appendThreadNotice(env, threadId, notice);
    }),
  );
};

const resourceForWorkspace = async (
  env: Env,
  workspaceId: string,
  resourceId: string,
) => {
  const row = await env.DB.prepare(
    "SELECT * FROM resources WHERE id = ? AND workspace_id = ? AND archived_at IS NULL",
  )
    .bind(resourceId, workspaceId)
    .first<IResourceDbRow>();
  if (!row) throw new Error("Resource not found in workspace");
  return row;
};

const recordResourceCreated = async (
  env: Env,
  actor: IMcpActor,
  input: {
    workspaceId: string;
    accountId: string;
    resource: IResource;
  },
) => {
  await writeAudit(env, actor, {
    workspaceId: input.workspaceId,
    accountId: input.accountId,
    kind: "resource.created",
    data: {
      resourceId: input.resource.id,
      kind: input.resource.kind,
      name: input.resource.name,
    },
  });
  await notifyWorkspace(env, input.workspaceId, {
    type: "resource.created",
    resource: input.resource,
  });
};

const insertResourceRow = async (
  env: Env,
  input: {
    id: string;
    workspaceId: string;
    kind: string;
    name: string;
    config: Record<string, unknown>;
    ownerId: string;
    createdAt: number;
  },
) => {
  await env.DB.prepare(
    `INSERT INTO resources (id, workspace_id, kind, name, config_json, owner_user_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      input.id,
      input.workspaceId,
      input.kind,
      input.name,
      JSON.stringify(input.config),
      input.ownerId,
      input.createdAt,
    )
    .run();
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
  if (kind.data === "jam_board") {
    throw new Error("Use create_board to create Jam boards");
  }
  const id = `res-${crypto.randomUUID()}`;
  const createdAt = Date.now();
  const name = cleanName(input.name);
  await insertResourceRow(env, {
    id,
    workspaceId: input.workspaceId,
    kind: kind.data,
    name,
    config: input.config ?? {},
    ownerId: actor.id,
    createdAt,
  });
  const resource: IResource = {
    id,
    workspaceId: input.workspaceId,
    kind: kind.data,
    name,
    ownerUserId: actor.id,
    createdAt,
  };
  await recordResourceCreated(env, actor, {
    workspaceId: input.workspaceId,
    accountId: access.workspace.account_id,
    resource,
  });
  return resource;
};

const announceResourceUpdate = async (
  env: Env,
  actor: IMcpActor,
  row: IResourceDbRow,
  name: string,
) => {
  const threadIds = await linkedThreadIdsForResource(env, row.id);
  if (threadIds.length === 0) return;
  await refreshLinkedThreads(env, threadIds, {
    event: "resource.updated",
    text: resourceNoticeText({
      actorName: actor.name,
      action: "updated",
      kind: row.kind,
      name: row.name,
      nextName: name,
    }),
  });
};

const MASKED_RESOURCE_KINDS: Record<string, true> = {
  secret: true,
  vault: true,
};

const parseResourceConfig = (raw: string): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore malformed stored config.
  }
  return {};
};

export const getResourceDetail = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  resourceId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const row = await resourceForWorkspace(env, workspaceId, resourceId);
  const configMasked = Boolean(MASKED_RESOURCE_KINDS[row.kind]);
  return {
    resource: toResource(row),
    config: configMasked ? null : parseResourceConfig(row.config_json),
    configMasked,
    linkedThreadIds: await linkedThreadIdsForResource(env, resourceId),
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
  if (row.kind === "jam_board") {
    throw new Error("Use rename_board to rename Jam boards");
  }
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
  const resource = toResource({ ...row, name });
  await notifyWorkspace(
    env,
    input.workspaceId,
    row.kind === "sandbox"
      ? { type: "workspace.refresh" }
      : { type: "resource.updated", resource },
  );
  await writeAudit(env, actor, {
    workspaceId: input.workspaceId,
    accountId: access.workspace.account_id,
    kind: "resource.updated",
    data: { resourceId: row.id, name },
  });
  await announceResourceUpdate(env, actor, row, name);
  return resource;
};

export const archiveResource = async (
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
  if (row.kind === "jam_board") {
    throw new Error("Use archive_board to archive Jam boards");
  }
  const archivedAt = Date.now();
  await env.DB.prepare("UPDATE resources SET archived_at = ? WHERE id = ?")
    .bind(archivedAt, resourceId)
    .run();
  const resource = toResource({ ...row, archived_at: archivedAt });
  await notifyWorkspace(env, workspaceId, {
    type: "resource.updated",
    resource,
  });
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "resource.archived",
    data: { resourceId, kind: row.kind, name: row.name },
  });
  const threadIds = await linkedThreadIdsForResource(env, resourceId);
  await refreshLinkedThreads(env, threadIds, {
    event: "resource.archived",
    text: resourceNoticeText({
      actorName: actor.name,
      action: "archived",
      kind: row.kind,
      name: row.name,
    }),
  });
  return resource;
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
  if (threadAccess.thread.read_only) {
    throw new Error("Thread is read-only");
  }
  return threadAccess;
};

const upsertThreadResourceLink = async (
  env: Env,
  input: {
    threadId: string;
    resourceId: string;
    access: IResourceLinkAccess;
    actorId: string;
  },
) => {
  const existing = await env.DB.prepare(
    "SELECT 1 AS ok FROM thread_resource_links WHERE thread_id = ? AND resource_id = ?",
  )
    .bind(input.threadId, input.resourceId)
    .first<{ ok: number }>();
  await env.DB.prepare(
    `INSERT OR REPLACE INTO thread_resource_links
      (thread_id, resource_id, access_json, added_by, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(
      input.threadId,
      input.resourceId,
      JSON.stringify(input.access),
      input.actorId,
      Date.now(),
    )
    .run();
  return Boolean(existing);
};

const announceResourceLinked = async (
  env: Env,
  actor: IMcpActor,
  input: {
    threadId: string;
    kind: string;
    name: string;
    existing: boolean;
  },
) => {
  await appendThreadNotice(env, input.threadId, {
    event: input.existing ? "resource.updated" : "resource.linked",
    text: resourceNoticeText({
      actorName: actor.name,
      action: input.existing ? "updated" : "added",
      kind: input.kind,
      name: input.name,
    }),
  });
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
  const existing = await upsertThreadResourceLink(env, {
    threadId: input.threadId,
    resourceId: input.resourceId,
    access: linkAccess,
    actorId: actor.id,
  });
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
  await publishThreadResources(env, input.threadId);
  await announceResourceLinked(env, actor, {
    threadId: input.threadId,
    kind: row.kind,
    name: row.name,
    existing,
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
  const linked = await env.DB.prepare(
    `SELECT r.kind, r.name FROM thread_resource_links l
     JOIN resources r ON r.id = l.resource_id
     WHERE l.thread_id = ? AND l.resource_id = ?`,
  )
    .bind(threadId, resourceId)
    .first<{ kind: string; name: string }>();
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
  await publishThreadResources(env, threadId);
  if (result.meta.changes > 0 && linked) {
    await appendThreadNotice(env, threadId, {
      event: "resource.unlinked",
      text: resourceNoticeText({
        actorName: actor.name,
        action: "removed",
        kind: linked.kind,
        name: linked.name,
      }),
    });
  }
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
