import type { ISiteInput } from "../../contracts";
import type { Env } from "../../env";
import { archiveSite, createSite, updateSite } from "../../sites/service";
import { getSiteRowById, listSites, type ISiteRow } from "../../sites/store";
import {
  listThreadSandboxRows,
  listWorkspaceSandboxRows,
} from "../../sandboxes/store";
import { ensurePrincipal, requireWorkspace, type IMcpActor } from "./core";

export const listWorkspaceSites = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  return listSites(env, {
    workspaceId,
    userId: actor.id,
    principal: access.role === "principal",
  });
};

const resolveThreadTarget = async (
  env: Env,
  workspaceId: string,
  input: ISiteInput,
) => {
  const thread = await env.DB.prepare(
    "SELECT id, workspace_id, project_id FROM threads WHERE id = ?",
  )
    .bind(input.threadId)
    .first<{ id: string; workspace_id: string; project_id: string | null }>();
  if (!thread || thread.workspace_id !== workspaceId) {
    throw new Error("Thread not found");
  }
  const linked = await listThreadSandboxRows(env.DB, thread.id);
  if (input.sandboxId) {
    if (!linked.some(row => row.id === input.sandboxId)) {
      throw new Error("Sandbox is not linked to this thread");
    }
    return { thread, sandboxId: input.sandboxId };
  }
  const sandbox = linked.find(row => row.isDefault) ?? linked[0];
  if (!sandbox) throw new Error("Link a workspace to this thread first");
  return { thread, sandboxId: sandbox.id };
};

const resolveTarget = async (
  env: Env,
  workspaceId: string,
  input: ISiteInput,
) => {
  if (input.threadId) {
    return resolveThreadTarget(env, workspaceId, input);
  }
  if (!input.sandboxId) throw new Error("sandboxId or threadId is required");
  const rows = await listWorkspaceSandboxRows(env.DB, workspaceId);
  if (!rows.some(row => row.id === input.sandboxId)) {
    throw new Error("Workspace not found");
  }
  return { thread: null, sandboxId: input.sandboxId };
};

export const exposeWorkspaceSite = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  input: ISiteInput,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const resolved = await resolveTarget(env, workspaceId, input);
  return {
    site: await createSite(env, {
      workspaceId,
      projectId: resolved.thread?.project_id ?? null,
      threadId: resolved.thread?.id ?? null,
      sandboxId: resolved.sandboxId,
      body: input,
      actor,
    }),
  };
};

const loadSite = async (env: Env, actor: IMcpActor, workspaceId: string) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  return access;
};

export const updateWorkspaceSite = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  siteId: string,
  input: { title?: string; slug?: string },
) => {
  await loadSite(env, actor, workspaceId);
  const row = await getSiteRowById(env, siteId);
  if (!row || row.workspace_id !== workspaceId) {
    throw new Error("Site not found");
  }
  return {
    site: await updateSite(env, { site: row, body: input, actor }),
  };
};

export const archiveWorkspaceSite = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  siteId: string,
) => {
  await loadSite(env, actor, workspaceId);
  const row: ISiteRow | null = await getSiteRowById(env, siteId);
  if (!row || row.workspace_id !== workspaceId) {
    throw new Error("Site not found");
  }
  await archiveSite(env, { site: row, actor });
  return { archived: true, siteId, slug: row.slug };
};
