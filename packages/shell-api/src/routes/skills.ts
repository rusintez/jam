import { Hono, type Context } from "hono";
import { zSkillInput, type ISkill } from "../contracts";
import { getWorkspaceAccess } from "../db/workspaces";
import { brandStyleSkill } from "../skills/brand-style";
import { isStudioSkillName, studioLibrarySkill } from "../skills/studio";
import { isBuiltinAiheroName, toBuiltinLibrarySkills } from "../skills/aihero";
import type { AppEnv, Env } from "../env";
import {
  archiveResource,
  createResource,
  updateResource,
} from "../mcp/service/manage-library";

type ISkillRow = {
  id: string;
  workspace_id: string;
  name: string;
  config_json: string;
  created_at: number;
};

const skills = new Hono<AppEnv>();

const requirePrincipal = async (c: Context<AppEnv>, workspaceId: string) => {
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    workspaceId,
  );
  if (!access || access.role !== "principal") return null;
  return access;
};

const toSkill = (row: ISkillRow): ISkill => {
  let config: { description?: unknown; instructions?: unknown } = {};
  try {
    config = JSON.parse(row.config_json) as typeof config;
  } catch {
    // Fall back to empty fields for legacy rows.
  }
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    name: row.name,
    description:
      typeof config.description === "string" ? config.description : "",
    instructions:
      typeof config.instructions === "string" ? config.instructions : "",
    createdAt: row.created_at,
    builtIn: false,
  };
};

const listSkillRows = async (env: Env, workspaceId: string) =>
  (
    await env.DB.prepare(
      `SELECT id, workspace_id, name, config_json, created_at
       FROM resources
       WHERE workspace_id = ? AND kind = 'skill' AND archived_at IS NULL
       ORDER BY created_at ASC`,
    )
      .bind(workspaceId)
      .all<ISkillRow>()
  ).results;

const findSkill = async (env: Env, workspaceId: string, skillId: string) =>
  env.DB.prepare(
    `SELECT id, workspace_id, name, config_json, created_at
     FROM resources
     WHERE id = ? AND workspace_id = ? AND kind = 'skill' AND archived_at IS NULL`,
  )
    .bind(skillId, workspaceId)
    .first<ISkillRow>();

const duplicateName = async (
  env: Env,
  workspaceId: string,
  name: string,
  exceptId?: string,
) => {
  const row = await env.DB.prepare(
    `SELECT id FROM resources
     WHERE workspace_id = ? AND kind = 'skill' AND lower(name) = lower(?)
       AND archived_at IS NULL`,
  )
    .bind(workspaceId, name)
    .first<{ id: string }>();
  return Boolean(row && row.id !== exceptId);
};

skills.get("/workspaces/:workspaceId/skills", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const rows = await listSkillRows(c.env, workspaceId);
  return c.json({
    skills: [
      ...rows.map(toSkill),
      studioLibrarySkill(workspaceId),
      studioLibrarySkill(workspaceId, brandStyleSkill),
      ...toBuiltinLibrarySkills(workspaceId),
    ],
  });
});

skills.post("/workspaces/:workspaceId/skills", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const parsed = zSkillInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid skill" }, 400);
  if (
    isBuiltinAiheroName(parsed.data.name) ||
    isStudioSkillName(parsed.data.name)
  ) {
    return c.json(
      { error: "A built-in skill with that name already exists" },
      409,
    );
  }
  if (await duplicateName(c.env, workspaceId, parsed.data.name)) {
    return c.json({ error: "A skill with that name already exists" }, 409);
  }
  const resource = await createResource(c.env, c.get("user"), {
    workspaceId,
    kind: "skill",
    name: parsed.data.name,
    config: {
      description: parsed.data.description,
      instructions: parsed.data.instructions,
    },
  });
  const skill: ISkill = {
    id: resource.id,
    workspaceId,
    name: parsed.data.name,
    description: parsed.data.description,
    instructions: parsed.data.instructions,
    createdAt: resource.createdAt,
    builtIn: false,
  };
  return c.json(skill, { status: 201 });
});

skills.patch("/workspaces/:workspaceId/skills/:skillId", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const parsed = zSkillInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid skill" }, 400);
  const skillId = c.req.param("skillId");
  const existing = await findSkill(c.env, workspaceId, skillId);
  if (!existing) return c.json({ error: "Skill not found" }, 404);
  if (
    isBuiltinAiheroName(parsed.data.name) ||
    isStudioSkillName(parsed.data.name)
  ) {
    return c.json(
      { error: "A built-in skill with that name already exists" },
      409,
    );
  }
  if (await duplicateName(c.env, workspaceId, parsed.data.name, skillId)) {
    return c.json({ error: "A skill with that name already exists" }, 409);
  }
  await updateResource(c.env, c.get("user"), {
    workspaceId,
    resourceId: skillId,
    name: parsed.data.name,
    config: {
      description: parsed.data.description,
      instructions: parsed.data.instructions,
    },
  });
  return c.json({ ...toSkill(existing), ...parsed.data });
});

skills.post("/workspaces/:workspaceId/skills/:skillId/archive", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const skillId = c.req.param("skillId");
  const existing = await findSkill(c.env, workspaceId, skillId);
  if (!existing) return c.json({ error: "Skill not found" }, 404);
  const resource = await archiveResource(
    c.env,
    c.get("user"),
    workspaceId,
    skillId,
  );
  return c.json({ archived: true, skillId, resource });
});

export { skills };
