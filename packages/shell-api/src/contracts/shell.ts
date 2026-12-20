import { z } from "zod";

export const zShellTab = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  sandboxId: z.string().min(1),
  title: z.string().min(1),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});
export type IShellTab = z.infer<typeof zShellTab>;

export const zShellTabList = z.object({
  tabs: z.array(zShellTab),
});
export type IShellTabList = z.infer<typeof zShellTabList>;

export const zShellTabResponse = z.object({
  tab: zShellTab,
});
export type IShellTabResponse = z.infer<typeof zShellTabResponse>;
