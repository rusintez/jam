import { Hono, type Context } from "hono";
import { zSkillInput, type ISkill, type ISkillInput } from "../contracts";
import { getWorkspaceAccess } from "../db/workspaces";
import { isBuiltinAiheroName, toBuiltinLibrarySkills } from "../skills/aihero";
import type { AppEnv, Env } from "../env";
import { writeAudit } from "../mcp/service/core";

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
       FROM resources WHERE workspace_id = ? AND kind = 'skill'
       ORDER BY created_at ASC`,
    )
      .bind(workspaceId)
      .all<ISkillRow>()
  ).results;

const findSkill = async (env: Env, workspaceId: string, skillId: string) =>
  env.DB.prepare(
    `SELECT id, workspace_id, name, config_json, created_at
     FROM resources WHERE id = ? AND workspace_id = ? AND kind = 'skill'`,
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
     WHERE workspace_id = ? AND kind = 'skill' AND lower(name) = lower(?)`,
  )
    .bind(workspaceId, name)
    .first<{ id: string }>();
  return Boolean(row && row.id !== exceptId);
};

const audit = async (
  c: Context<AppEnv>,
  workspaceId: string,
  accountId: string,
  kind: string,
  data: Record<string, unknown>,
) => {
  await writeAudit(c.env, c.get("user"), {
    workspaceId,
    accountId,
    kind,
    data,
  });
};

skills.get("/workspaces/:workspaceId/skills", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const rows = await listSkillRows(c.env, workspaceId);
  return c.json({
    skills: [...rows.map(toSkill), ...toBuiltinLibrarySkills(workspaceId)],
  });
});

const createSkill = async (
  env: Env,
  workspaceId: string,
  actorId: string,
  input: ISkillInput,
): Promise<ISkill> => {
  const id = `res-${crypto.randomUUID()}`;
  const createdAt = Date.now();
  await env.DB.prepare(
    `INSERT INTO resources
      (id, workspace_id, kind, name, config_json, owner_user_id, created_at)
     VALUES (?, ?, 'skill', ?, ?, ?, ?)`,
  )
    .bind(
      id,
      workspaceId,
      input.name,
      JSON.stringify({
        description: input.description,
        instructions: input.instructions,
      }),
      actorId,
      createdAt,
    )
    .run();
  return {
    id,
    workspaceId,
    name: input.name,
    description: input.description,
    instructions: input.instructions,
    createdAt,
    builtIn: false,
  };
};

skills.post("/workspaces/:workspaceId/skills", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const parsed = zSkillInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid skill" }, 400);
  if (isBuiltinAiheroName(parsed.data.name)) {
    return c.json(
      { error: "A built-in skill with that name already exists" },
      409,
    );
  }
  if (await duplicateName(c.env, workspaceId, parsed.data.name)) {
    return c.json({ error: "A skill with that name already exists" }, 409);
  }
  const skill = await createSkill(
    c.env,
    workspaceId,
    c.get("userId"),
    parsed.data,
  );
  await audit(c, workspaceId, access.workspace.account_id, "resource.created", {
    resourceId: skill.id,
    kind: "skill",
    name: skill.name,
  });
  return c.json(skill, { status: 201 });
});

const updateSkill = async (env: Env, skillId: string, input: ISkillInput) => {
  await env.DB.prepare(
    "UPDATE resources SET name = ?, config_json = ? WHERE id = ?",
  )
    .bind(
      input.name,
      JSON.stringify({
        description: input.description,
        instructions: input.instructions,
      }),
      skillId,
    )
    .run();
};

skills.patch("/workspaces/:workspaceId/skills/:skillId", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const parsed = zSkillInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid skill" }, 400);
  const skillId = c.req.param("skillId");
  const existing = await findSkill(c.env, workspaceId, skillId);
  if (!existing) return c.json({ error: "Skill not found" }, 404);
  if (isBuiltinAiheroName(parsed.data.name)) {
    return c.json(
      { error: "A built-in skill with that name already exists" },
      409,
    );
  }
  if (await duplicateName(c.env, workspaceId, parsed.data.name, skillId)) {
    return c.json({ error: "A skill with that name already exists" }, 409);
  }
  await updateSkill(c.env, skillId, parsed.data);
  await audit(c, workspaceId, access.workspace.account_id, "resource.updated", {
    resourceId: skillId,
    kind: "skill",
    name: parsed.data.name,
  });
  return c.json({ ...toSkill(existing), ...parsed.data });
});

skills.delete("/workspaces/:workspaceId/skills/:skillId", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const skillId = c.req.param("skillId");
  const existing = await findSkill(c.env, workspaceId, skillId);
  if (!existing) return c.json({ error: "Skill not found" }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare(
      "DELETE FROM thread_resource_links WHERE resource_id = ?",
    ).bind(skillId),
    c.env.DB.prepare("DELETE FROM resources WHERE id = ?").bind(skillId),
  ]);
  await audit(c, workspaceId, access.workspace.account_id, "resource.deleted", {
    resourceId: skillId,
    kind: "skill",
    name: existing.name,
  });
  return c.json({ deleted: true, skillId });
});

export { skills };
