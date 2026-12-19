import { z } from "zod";
import { zInviteKind } from "./auth";
import { zApprovalPolicy, zModelId, zThinkingLevel } from "./tenancy";

export const zWorkspaceFileEntry = z.object({
  path: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["file", "directory"]),
  size: z.number().int().nonnegative().optional(),
});
export type IWorkspaceFileEntry = z.infer<typeof zWorkspaceFileEntry>;

export const zWorkspaceFiles = z.object({
  entries: z.array(zWorkspaceFileEntry),
  truncated: z.boolean(),
});
export type IWorkspaceFiles = z.infer<typeof zWorkspaceFiles>;

export const zWorkspaceFileContent = z.object({
  path: z.string().min(1),
  content: z.string(),
  truncated: z.boolean(),
});
export type IWorkspaceFileContent = z.infer<typeof zWorkspaceFileContent>;

export const zWorkspaceMetrics = z.object({
  cpuPercent: z.number().min(0).max(100),
  cpuCores: z.number().int().min(1),
  memoryUsedBytes: z.number().nonnegative(),
  memoryTotalBytes: z.number().nonnegative(),
  diskUsedBytes: z.number().nonnegative(),
  diskTotalBytes: z.number().nonnegative(),
});
export type IWorkspaceMetrics = z.infer<typeof zWorkspaceMetrics>;

export const zWorkspaceService = z.object({
  name: z.string().min(1),
  process: z.string(),
  status: z.string(),
  hostname: z.string(),
  port: z.number().int().nonnegative().nullable(),
  path: z.string(),
  url: z.string().nullable(),
});
export type IWorkspaceService = z.infer<typeof zWorkspaceService>;

export const zWorkspaceRuntime = z.object({
  sandboxId: z.string().min(1),
  hostname: z.string().nullable(),
  status: z.string(),
  metrics: zWorkspaceMetrics,
  services: z.array(zWorkspaceService),
});
export type IWorkspaceRuntime = z.infer<typeof zWorkspaceRuntime>;

export const zWorkspaceDesktopState = z.object({
  status: z.enum(["missing", "provisioning", "ready", "error"]),
  logTail: z.string(),
  error: z.string().nullable(),
});
export type IWorkspaceDesktopState = z.infer<typeof zWorkspaceDesktopState>;

export const zWorkspaceDesktopSession = z.object({
  url: z.string().url(),
});
export type IWorkspaceDesktopSession = z.infer<typeof zWorkspaceDesktopSession>;

export const zRenameWorkspaceInput = z.object({
  name: z.string().trim().min(1).max(80),
});
export type IRenameWorkspaceInput = z.infer<typeof zRenameWorkspaceInput>;

export const zCreateWorkspaceInput = z.object({
  name: z.string().trim().min(1).max(80),
});
export type ICreateWorkspaceInput = z.infer<typeof zCreateWorkspaceInput>;

export const zWorkspaceApprovalPolicyInput = z.object({
  approvalPolicy: zApprovalPolicy,
});
export type IWorkspaceApprovalPolicyInput = z.infer<
  typeof zWorkspaceApprovalPolicyInput
>;

export const zWorkspaceModelInput = z.object({
  modelId: zModelId,
  thinkingLevel: zThinkingLevel,
});
export type IWorkspaceModelInput = z.infer<typeof zWorkspaceModelInput>;

export const zTeamMember = z.object({
  userId: z.string().min(1),
  name: z.string(),
  email: z.string().min(1),
  role: z.string().min(1),
});
export type ITeamMember = z.infer<typeof zTeamMember>;

export const zTeamInvite = z.object({
  id: z.string().min(1),
  kind: zInviteKind,
  email: z.string().email().nullable(),
  threadId: z.string().min(1),
  threadTitle: z.string(),
  expiresAt: z.number().int().nonnegative(),
});
export type ITeamInvite = z.infer<typeof zTeamInvite>;

export const zWorkspaceTeam = z.object({
  members: z.array(zTeamMember),
  invites: z.array(zTeamInvite),
});
export type IWorkspaceTeam = z.infer<typeof zWorkspaceTeam>;
