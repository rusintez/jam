import type { IProject, IProjectColor, IProjectGlyph } from "../../contracts";
import { toProject, type IProjectRow } from "../../db/rows";
import type { Env } from "../../env";
import { notifyWorkspace } from "../../workspace/notify";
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
  const next = await env.DB.prepare(
    "SELECT COALESCE(MAX(position), -1) + 1 AS position FROM projects WHERE workspace_id = ?",
  )
    .bind(workspaceId)
    .first<{ position: number }>();
  await env.DB.prepare(
    "INSERT INTO projects (id, workspace_id, name, glyph, color, created_at, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(id, workspaceId, clean, glyph, color, createdAt, next?.position ?? 0)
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
    "SELECT name, glyph, color, created_at FROM projects WHERE id = ? AND workspace_id = ? AND archived_at IS NULL",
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

export const archiveProject = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  projectIdValue: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const existing = await env.DB.prepare(
    `SELECT name, glyph, color, created_at, archived_at
     FROM projects WHERE id = ? AND workspace_id = ?`,
  )
    .bind(projectIdValue, workspaceId)
    .first<{
      name: string;
      glyph: string | null;
      color: string | null;
      created_at: number;
      archived_at: number | null;
    }>();
  if (!existing) return fail("Project not found", 404);
  const archivedAt = existing.archived_at ?? Date.now();
  await env.DB.prepare(
    "UPDATE projects SET archived_at = ? WHERE id = ? AND workspace_id = ?",
  )
    .bind(archivedAt, projectIdValue, workspaceId)
    .run();
  const project = {
    id: projectIdValue,
    workspaceId,
    name: existing.name,
    glyph: parseProjectGlyph(existing.glyph),
    color: parseProjectColor(existing.color),
    archivedAt,
    createdAt: existing.created_at,
  };
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    kind: "project.archived",
    data: { projectId: projectIdValue, name: existing.name },
  });
  await notifyWorkspace(env, workspaceId, {
    type: "project.updated",
    project,
  });
  return project;
};

const orderedProjects = async (env: Env, workspaceId: string) => {
  const rows = await env.DB.prepare(
    `SELECT * FROM projects
     WHERE workspace_id = ? AND archived_at IS NULL
     ORDER BY position ASC, created_at ASC`,
  )
    .bind(workspaceId)
    .all<IProjectRow>();
  return rows.results.map(toProject);
};

export const reorderProjects = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  input: { projectIds: string[] },
): Promise<IProject[]> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const ids = input.projectIds;
  if (new Set(ids).size !== ids.length) {
    return fail("Project ids must be unique", 400);
  }
  const current = await orderedProjects(env, workspaceId);
  const known = new Set(current.map(project => project.id));
  if (ids.some(id => !known.has(id))) {
    return fail("Project not found", 404);
  }
  const requested = new Set(ids);
  const rest = current
    .map(project => project.id)
    .filter(id => !requested.has(id));
  const finalOrder = [...ids, ...rest];
  await env.DB.batch(
    finalOrder.map((id, position) =>
      env.DB.prepare(
        "UPDATE projects SET position = ? WHERE id = ? AND workspace_id = ?",
      ).bind(position, id, workspaceId),
    ),
  );
  await notifyWorkspace(env, workspaceId, {
    type: "project.reordered",
    workspaceId,
    projectIds: finalOrder,
  });
  const byId = new Map(current.map(project => [project.id, project]));
  return finalOrder.flatMap(id => {
    const project = byId.get(id);
    return project ? [project] : [];
  });
};
