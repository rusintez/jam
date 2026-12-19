import { z } from "zod";

export const zProjectStyleGuide = z.object({
  projectId: z.string().min(1),
  workspaceId: z.string().min(1),
  name: z.string().min(1),
  content: z.string(),
  updatedBy: z.string().min(1),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});
export type IProjectStyleGuide = z.infer<typeof zProjectStyleGuide>;

export const zProjectStyleGuideInput = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  content: z.string().trim().min(1).max(60_000),
});
export type IProjectStyleGuideInput = z.infer<typeof zProjectStyleGuideInput>;

export const zProjectStyleGuideResponse = z.object({
  styleGuide: zProjectStyleGuide.nullable(),
});
export type IProjectStyleGuideResponse = z.infer<
  typeof zProjectStyleGuideResponse
>;

export const zProjectStyleGuideList = z.object({
  styleGuides: z.array(zProjectStyleGuide),
});
export type IProjectStyleGuideList = z.infer<typeof zProjectStyleGuideList>;
