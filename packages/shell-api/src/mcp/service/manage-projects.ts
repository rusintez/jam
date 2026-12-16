import type { Env } from "../../env";
import {
  ensurePrincipal,
  requireWorkspace,
  writeAudit,
  type IMcpActor,
} from "./core";

const projectId = () => `prj-${crypto.randomUUID()}`;

export const createProject = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  name: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const clean = name.trim();
  if (!clean) throw new Error("Project name is required");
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
  return { id, workspaceId, name: clean, createdAt };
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
  const clean = name.trim();
  if (!clean) throw new Error("Project name is required");
  const result = await env.DB.prepare(
    "UPDATE projects SET name = ? WHERE id = ? AND workspace_id = ?",
  )
    .bind(clean, projectIdValue, workspaceId)
    .run();
  if (!result.meta.changes) throw new Error("Project not found");
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "project.renamed",
    data: { projectId: projectIdValue, name: clean },
  });
  return { id: projectIdValue, workspaceId, name: clean };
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
  if (!existing) throw new Error("Project not found");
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
  return { deleted: true, projectId: projectIdValue };
};
