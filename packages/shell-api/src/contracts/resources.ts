import { z } from "zod";
import { zTimestamp } from "./tenancy";

export const zResourceKind = z.enum([
  "site",
  "skill",
  "connector",
  "jam_board",
  "design",
  "file",
  "mailbox",
  "vault",
  "secret",
  "computer",
  "other",
]);
export type IResourceKind = z.infer<typeof zResourceKind>;

export const zResourceLinkAccess = z.object({
  inspect: z.boolean().default(true),
  use: z.boolean().default(false),
  write: z.boolean().default(false),
});
export type IResourceLinkAccess = z.infer<typeof zResourceLinkAccess>;

export const zResource = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  kind: zResourceKind,
  name: z.string().min(1),
  ownerUserId: z.string().min(1),
  createdAt: zTimestamp,
});
export type IResource = z.infer<typeof zResource>;

export const zThreadResourceLink = z.object({
  threadId: z.string().min(1),
  resourceId: z.string().min(1),
  kind: zResourceKind,
  name: z.string().min(1),
  access: zResourceLinkAccess,
  addedBy: z.string().min(1),
});
export type IThreadResourceLink = z.infer<typeof zThreadResourceLink>;

export const zLinkResourceInput = z.object({
  resourceId: z.string().min(1),
  access: zResourceLinkAccess.partial().optional(),
});
export type ILinkResourceInput = z.infer<typeof zLinkResourceInput>;
