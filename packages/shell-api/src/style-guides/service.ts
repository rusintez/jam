import type { IProjectStyleGuideInput, IProjectStyleGuide } from "../contracts";
import type { Env } from "../env";
import { writeAudit } from "../mcp/service/core";

type IStyleGuideRow = {
  project_id: string;
  workspace_id: string;
  name: string;
  content: string;
  updated_by: string;
  created_at: number;
  updated_at: number;
};

const toGuide = (row: IStyleGuideRow): IProjectStyleGuide => ({
  projectId: row.project_id,
  workspaceId: row.workspace_id,
  name: row.name,
  content: row.content,
  updatedBy: row.updated_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const getProjectStyleGuide = async (
  env: Env,
  projectId: string,
): Promise<IProjectStyleGuide | null> => {
  const row = await env.DB.prepare(
    "SELECT * FROM project_style_guides WHERE project_id = ?",
  )
    .bind(projectId)
    .first<IStyleGuideRow>();
  return row ? toGuide(row) : null;
};

export const listProjectStyleGuides = async (
  env: Env,
  workspaceId: string,
): Promise<IProjectStyleGuide[]> => {
  const rows = await env.DB.prepare(
    `SELECT * FROM project_style_guides
     WHERE workspace_id = ? ORDER BY updated_at DESC`,
  )
    .bind(workspaceId)
    .all<IStyleGuideRow>();
  return rows.results.map(toGuide);
};

export const getStyleGuideForThread = async (env: Env, threadId: string) => {
  const row = await env.DB.prepare(
    `SELECT g.* FROM project_style_guides g
     JOIN threads t ON t.project_id = g.project_id
     WHERE t.id = ?`,
  )
    .bind(threadId)
    .first<IStyleGuideRow>();
  return row ? toGuide(row) : null;
};

export const setProjectStyleGuide = async (
  env: Env,
  input: {
    workspaceId: string;
    projectId: string;
    content: string;
    name?: string;
    updatedBy: string;
  },
): Promise<IProjectStyleGuide> => {
  const now = Date.now();
  const name = input.name?.trim() || "DESIGN.md";
  await env.DB.prepare(
    `INSERT INTO project_style_guides
      (project_id, workspace_id, name, content, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(project_id) DO UPDATE SET
       name = excluded.name,
       content = excluded.content,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`,
  )
    .bind(
      input.projectId,
      input.workspaceId,
      name,
      input.content,
      input.updatedBy,
      now,
      now,
    )
    .run();
  const guide = await getProjectStyleGuide(env, input.projectId);
  return guide!;
};

export const deleteProjectStyleGuide = async (env: Env, projectId: string) => {
  await env.DB.prepare("DELETE FROM project_style_guides WHERE project_id = ?")
    .bind(projectId)
    .run();
};

export const renderProjectStyleGuidePrompt = (
  guide: IProjectStyleGuide | null,
): string | undefined => {
  if (!guide || !guide.content.trim()) return undefined;
  return `## Project style guide (${guide.name})
The project has an active DESIGN.md style guide. Apply it to all websites, previews, designs, and visual artifacts generated in this project. It takes precedence over generic design defaults; do not edit it without the principal asking.
<design-md>
${guide.content.trim()}
</design-md>`;
};

export const styleGuideAudit = async (
  env: Env,
  actor: { id: string; email?: string; name?: string; picture?: string | null },
  input: {
    workspaceId: string;
    projectId: string;
    kind: "project.style_guide_updated" | "project.style_guide_cleared";
    name?: string;
  },
) => {
  const workspace = await env.DB.prepare(
    "SELECT account_id FROM workspaces WHERE id = ?",
  )
    .bind(input.workspaceId)
    .first<{ account_id: string }>();
  await writeAudit(
    env,
    {
      id: actor.id,
      email: actor.email ?? "",
      name: actor.name ?? "",
      picture: actor.picture ?? null,
    },
    {
      workspaceId: input.workspaceId,
      accountId: workspace?.account_id ?? null,
      kind: input.kind,
      data: { projectId: input.projectId, name: input.name },
    },
  );
};

export type { IProjectStyleGuideInput };
