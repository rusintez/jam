import type { IProjectColor, IProjectGlyph } from "../../contracts";
import type { Env } from "../../env";
import { notifyWorkspace } from "../../workspace/notify";
import { getThreadSummary } from "../../db/threads";
import {
  DEFAULT_PROJECT_COLOR,
  DEFAULT_PROJECT_GLYPH,
  parseProjectColor,
  parseProjectGlyph,
} from "../../projects/model";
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
  input: {
    name: string;
    glyph?: IProjectGlyph;
    color?: IProjectColor;
  },
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const clean = normalizeProjectName(input.name);
  const glyph = input.glyph ?? DEFAULT_PROJECT_GLYPH;
  const color = input.color ?? DEFAULT_PROJECT_COLOR;
  const id = projectId();
  const createdAt = Date.now();
  await env.DB.prepare(
    "INSERT INTO projects (id, workspace_id, name, glyph, color, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(id, workspaceId, clean, glyph, color, createdAt)
    .run();
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "project.created",
    data: { projectId: id, name: clean, glyph, color },
  });
  const project = { id, workspaceId, name: clean, glyph, color, createdAt };
  await notifyWorkspace(env, workspaceId, { type: "project.created", project });
  return project;
};

export const updateProject = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  projectIdValue: string,
  input: {
    name?: string;
    glyph?: IProjectGlyph;
    color?: IProjectColor;
  },
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const existing = await env.DB.prepare(
    "SELECT name, glyph, color, created_at FROM projects WHERE id = ? AND workspace_id = ?",
  )
    .bind(projectIdValue, workspaceId)
    .first<{
      name: string;
      glyph: string | null;
      color: string | null;
      created_at: number;
    }>();
  if (!existing) return fail("Project not found", 404);
  const name =
    input.name === undefined ? existing.name : normalizeProjectName(input.name);
  const glyph = input.glyph ?? parseProjectGlyph(existing.glyph);
  const color = input.color ?? parseProjectColor(existing.color);
  await env.DB.prepare(
    "UPDATE projects SET name = ?, glyph = ?, color = ? WHERE id = ? AND workspace_id = ?",
  )
    .bind(name, glyph, color, projectIdValue, workspaceId)
    .run();
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "project.updated",
    data: { projectId: projectIdValue, name, glyph, color },
  });
  const project = {
    id: projectIdValue,
    workspaceId,
    name,
    glyph,
    color,
    createdAt: existing.created_at,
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
