import { z } from "zod";

export const zSkillInput = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(400),
  instructions: z.string().trim().min(1).max(20_000),
});
export type ISkillInput = z.infer<typeof zSkillInput>;

export const zSkill = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  instructions: z.string(),
  createdAt: z.number().int().nonnegative(),
  builtIn: z.boolean(),
  source: z.string().optional(),
  resourceCount: z.number().int().nonnegative().optional(),
});
export type ISkill = z.infer<typeof zSkill>;

export const zSkills = z.object({
  skills: z.array(zSkill),
});
export type ISkills = z.infer<typeof zSkills>;
