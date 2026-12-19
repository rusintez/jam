import { z } from "zod";

export const zTimestamp = z.number().int().nonnegative();

export const zUser = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string(),
  picture: z.string().nullable().optional(),
});
export type IUser = z.infer<typeof zUser>;

export const zAccountMemberRole = z.enum(["principal", "member"]);
export type IAccountMemberRole = z.infer<typeof zAccountMemberRole>;

export const zApprovalPolicy = z.enum(["destructive", "all"]);
export type IApprovalPolicy = z.infer<typeof zApprovalPolicy>;

export const zModelId = z.enum(["deepseek-flash", "deepseek-v4-pro"]);
export type IModelId = z.infer<typeof zModelId>;

export const zThinkingLevel = z.enum(["low", "high", "max"]);
export type IThinkingLevel = z.infer<typeof zThinkingLevel>;

export const zAccount = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  plan: z.string().min(1),
  seatLimit: z.number().int().positive(),
});
export type IAccount = z.infer<typeof zAccount>;

export const zWorkspaceSummary = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  role: zAccountMemberRole,
  imageUrl: z.string().min(1).nullable().optional(),
  approvalPolicy: zApprovalPolicy.optional(),
  defaultModelId: zModelId.optional(),
  defaultThinkingLevel: zThinkingLevel.optional(),
});
export type IWorkspaceSummary = z.infer<typeof zWorkspaceSummary>;

export const zCapabilities = z.object({
  principal: z.boolean(),
  cos: z.boolean(),
  library: z.boolean(),
  manageWorkspace: z.boolean(),
  createThread: z.boolean(),
  inviteToThread: z.boolean(),
  linkResources: z.boolean(),
});
export type ICapabilities = z.infer<typeof zCapabilities>;

export const zMeResponse = z.object({
  user: zUser,
  account: zAccount,
  isPrincipal: z.boolean(),
  workspaces: z.array(zWorkspaceSummary),
  capabilities: zCapabilities,
});
export type IMeResponse = z.infer<typeof zMeResponse>;
