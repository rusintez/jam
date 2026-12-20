import { z } from "zod";

export const zSetupActionId = z.enum(["thread", "project", "brand", "invite"]);
export type ISetupActionId = z.infer<typeof zSetupActionId>;

export const zSetupActionStatus = z.enum(["completed", "open", "skipped"]);
export type ISetupActionStatus = z.infer<typeof zSetupActionStatus>;

export const zSetupAction = z.strictObject({
  id: zSetupActionId,
  status: zSetupActionStatus,
  threadId: z.string().min(1).nullable().optional(),
  projectId: z.string().min(1).nullable().optional(),
  linkReady: z.boolean().optional(),
});
export type ISetupAction = z.infer<typeof zSetupAction>;

export const zSetupPreferencesPatch = z.strictObject({
  revision: z.number().int().nonnegative(),
  hidden: z.boolean().optional(),
  collapsed: z.boolean().optional(),
  skip: zSetupActionId.optional(),
  restore: zSetupActionId.optional(),
});
export type ISetupPreferencesPatch = z.infer<typeof zSetupPreferencesPatch>;

export const zWorkspaceSetup = z.strictObject({
  revision: z.number().int().nonnegative(),
  hidden: z.boolean(),
  collapsed: z.boolean(),
  skipped: z.array(zSetupActionId).max(4),
  completed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  actions: z.array(zSetupAction).max(4),
});
export type IWorkspaceSetup = z.infer<typeof zWorkspaceSetup>;
