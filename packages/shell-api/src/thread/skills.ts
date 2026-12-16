import type { Env } from "../env";

type ILinkedSkillRow = {
  name: string;
  config_json: string;
  access_json: string;
};

export type IThreadSkill = {
  name: string;
  description: string;
  instructions: string;
};

const accessAllowsUse = (json: string) => {
  try {
    const parsed = JSON.parse(json) as { use?: unknown };
    return parsed.use !== false;
  } catch {
    return true;
  }
};

export const loadThreadSkills = async (
  env: Env,
  threadId: string,
): Promise<IThreadSkill[]> => {
  const rows = (
    await env.DB.prepare(
      `SELECT r.name, r.config_json, l.access_json
       FROM thread_resource_links l
       JOIN resources r ON r.id = l.resource_id
       WHERE l.thread_id = ? AND r.kind = 'skill'
       ORDER BY l.created_at ASC`,
    )
      .bind(threadId)
      .all<ILinkedSkillRow>()
  ).results;
  const skills: IThreadSkill[] = [];
  for (const row of rows) {
    if (!accessAllowsUse(row.access_json)) continue;
    let config: { description?: unknown; instructions?: unknown } = {};
    try {
      config = JSON.parse(row.config_json) as typeof config;
    } catch {
      continue;
    }
    const description =
      typeof config.description === "string" ? config.description.trim() : "";
    const instructions =
      typeof config.instructions === "string" ? config.instructions.trim() : "";
    if (!instructions) continue;
    skills.push({
      name: row.name,
      description: description || row.name,
      instructions,
    });
  }
  return skills;
};

export const renderThreadSkillsPrompt = (
  skills: readonly IThreadSkill[],
): string | undefined => {
  if (skills.length === 0) return undefined;
  const sections = skills.map(
    skill =>
      `<skill name="${skill.name}">\n${skill.description}\n\n${skill.instructions}\n</skill>`,
  );
  return `## Workspace skills shared into this thread
Follow these skills when relevant to the user's request.

${sections.join("\n\n")}`;
};
