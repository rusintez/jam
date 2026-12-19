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

export const zWorkspaceStyleGuide = z.object({
  workspaceId: z.string().min(1),
  name: z.string().min(1),
  content: z.string(),
  updatedBy: z.string().min(1),
  revision: z.number().int().positive(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});
export type IWorkspaceStyleGuide = z.infer<typeof zWorkspaceStyleGuide>;

export const zWorkspaceStyleGuideInput = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  content: z.string().trim().min(1).max(60_000),
  revision: z.number().int().positive().optional(),
});
export type IWorkspaceStyleGuideInput = z.infer<
  typeof zWorkspaceStyleGuideInput
>;

export const zWorkspaceStyleGuideUrlInput = z.object({
  url: z.string().trim().min(1).max(2048),
});
export type IWorkspaceStyleGuideUrlInput = z.infer<
  typeof zWorkspaceStyleGuideUrlInput
>;

export const zWorkspaceStyleGuideBuildResponse = z.object({
  name: z.string().min(1),
  content: z.string().min(1).max(60_000),
  sourceUrl: z.string().url(),
  warnings: z.array(z.string()),
});
export type IWorkspaceStyleGuideBuildResponse = z.infer<
  typeof zWorkspaceStyleGuideBuildResponse
>;

export const zStyleGuideOverride = z.object({
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  name: z.string().min(1),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
});
export type IStyleGuideOverride = z.infer<typeof zStyleGuideOverride>;

export const zWorkspaceStyleGuideResponse = z.object({
  styleGuide: zWorkspaceStyleGuide.nullable(),
  overrides: z.array(zStyleGuideOverride),
});
export type IWorkspaceStyleGuideResponse = z.infer<
  typeof zWorkspaceStyleGuideResponse
>;

export const zThreadStyleGuide = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().min(1).nullable(),
  name: z.string().min(1),
  content: z.string(),
  revision: z.number().int().positive(),
  updatedAt: z.number().int().nonnegative(),
});
export type IThreadStyleGuide = z.infer<typeof zThreadStyleGuide>;

export const zThreadStyleGuideResponse = z.object({
  source: z.enum(["project", "workspace", "none"]),
  guide: zThreadStyleGuide.nullable(),
});
export type IThreadStyleGuideResponse = z.infer<
  typeof zThreadStyleGuideResponse
>;
