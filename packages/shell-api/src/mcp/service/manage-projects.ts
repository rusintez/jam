import type { Env } from "../../env";
import { notifyWorkspace } from "../../workspace/notify";
import { getThreadSummary } from "../../db/threads";
import {
  ensurePrincipal,
  fail,
  requireWorkspace,
  writeAudit,
  type IMcpActor,
} from "./core";

const projectId = () => `prj-${crypto.randomUUID()}`;

export const normalizeProjectName = (raw: string) => {
  const clean = raw.trim();
  if (!clean) fail("Project name is required", 400);
  if (clean.length > 80)
    fail("Project name must be 80 characters or fewer", 400);
  return clean;
};

export const createProject = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  name: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const clean = normalizeProjectName(name);
  const id = projectId();
  const createdAt = Date.now();
  await env.DB.prepare(
    "INSERT INTO projects (id, workspace_id, name, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind(id, workspaceId, clean, createdAt)
    .run();
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "project.created",
    data: { projectId: id, name: clean },
  });
  const project = { id, workspaceId, name: clean, createdAt };
  await notifyWorkspace(env, workspaceId, { type: "project.created", project });
  return project;
};

export const renameProject = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  projectIdValue: string,
  name: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const clean = normalizeProjectName(name);
  const result = await env.DB.prepare(
    "UPDATE projects SET name = ? WHERE id = ? AND workspace_id = ?",
  )
    .bind(clean, projectIdValue, workspaceId)
    .run();
  if (!result.meta.changes) fail("Project not found", 404);
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "project.renamed",
    data: { projectId: projectIdValue, name: clean },
  });
  const existing = await env.DB.prepare(
    "SELECT created_at FROM projects WHERE id = ? AND workspace_id = ?",
  )
    .bind(projectIdValue, workspaceId)
    .first<{ created_at: number }>();
  const project = {
    id: projectIdValue,
    workspaceId,
    name: clean,
    createdAt: existing?.created_at ?? Date.now(),
  };
  await notifyWorkspace(env, workspaceId, { type: "project.updated", project });
  return project;
};

export const deleteProject = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  projectIdValue: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const existing = await env.DB.prepare(
    "SELECT id, name FROM projects WHERE id = ? AND workspace_id = ?",
  )
    .bind(projectIdValue, workspaceId)
    .first<{ id: string; name: string }>();
  if (!existing) return fail("Project not found", 404);
  const movedRows = await env.DB.prepare(
    "SELECT id FROM threads WHERE project_id = ? AND workspace_id = ?",
  )
    .bind(projectIdValue, workspaceId)
    .all<{ id: string }>();
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE threads SET project_id = NULL WHERE project_id = ? AND workspace_id = ?",
    ).bind(projectIdValue, workspaceId),
    env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(projectIdValue),
  ]);
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "project.deleted",
    data: { projectId: projectIdValue, name: existing.name },
  });
  await notifyWorkspace(env, workspaceId, {
    type: "project.deleted",
    projectId: projectIdValue,
  });
  for (const row of movedRows.results) {
    const summary = await getThreadSummary(env.DB, row.id);
    if (summary) {
      await notifyWorkspace(env, workspaceId, {
        type: "thread.updated",
        thread: summary,
      });
    }
  }
  return { deleted: true, projectId: projectIdValue };
};
