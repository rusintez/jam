import { manifest, type SkillSource } from "agents/skills";
import type { ISkill } from "../contracts";
import raw from "./aihero/aihero-skills.json";

type IAiheroSkillData = {
  name: string;
  description: string;
  body: string;
  license?: string;
  metadata?: Record<string, string>;
  resources: Array<{
    path: string;
    content: string;
    encoding: "text" | "base64";
  }>;
};

export const AIHERO_SOURCE_URL = "https://www.aihero.dev/skills";
export const AIHERO_REPOSITORY_URL = "https://github.com/mattpocock/skills";
export const AIHERO_SKILLS = raw as IAiheroSkillData[];

export const aiheroSkillId = (name: string) => `builtin:aihero:${name}`;

export const isBuiltinAiheroName = (name: string) =>
  AIHERO_SKILLS.some(
    skill => skill.name.toLowerCase() === name.trim().toLowerCase(),
  );

export const toBuiltinLibrarySkills = (workspaceId: string): ISkill[] =>
  AIHERO_SKILLS.map(skill => ({
    id: aiheroSkillId(skill.name),
    workspaceId,
    name: skill.name,
    description: skill.description,
    instructions: skill.body,
    createdAt: 0,
    builtIn: true,
    source: "AI Hero",
    resourceCount: skill.resources.length,
  }));

export const aiheroSkillSource = (): SkillSource =>
  manifest({
    id: "shell:aihero",
    skills: AIHERO_SKILLS.map(skill => ({
      name: skill.name,
      description: skill.description,
      body: skill.body,
      license: "MIT",
      metadata: {
        ...skill.metadata,
        source: AIHERO_SOURCE_URL,
        repository: AIHERO_REPOSITORY_URL,
        author: "Matt Pocock",
        license: "MIT",
      },
      resources: skill.resources.map(resource => ({
        path: resource.path,
        content: resource.content,
        encoding: resource.encoding,
      })),
    })),
  });
