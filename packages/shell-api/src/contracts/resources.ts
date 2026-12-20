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
  "sandbox",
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
  archivedAt: zTimestamp.nullable().optional(),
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
  isDefault: z.boolean().optional(),
  status: z.string().optional(),
});
export type IThreadResourceLink = z.infer<typeof zThreadResourceLink>;

export const zLinkResourceInput = z.object({
  resourceId: z.string().min(1),
  access: zResourceLinkAccess.partial().optional(),
});
export type ILinkResourceInput = z.infer<typeof zLinkResourceInput>;

export const zCreateResourceInput = z.object({
  kind: zResourceKind,
  name: z.string().trim().min(1).max(120),
  config: z.record(z.string(), z.unknown()).optional(),
});
export type ICreateResourceInput = z.infer<typeof zCreateResourceInput>;

export const zUpdateResourceInput = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});
export type IUpdateResourceInput = z.infer<typeof zUpdateResourceInput>;

export const zResourceDetail = z.object({
  resource: zResource,
  config: z.record(z.string(), z.unknown()).nullable(),
  configMasked: z.boolean(),
  linkedThreadIds: z.array(z.string().min(1)),
});
export type IResourceDetail = z.infer<typeof zResourceDetail>;

export const zSandboxSummary = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  isDefault: z.boolean(),
  status: z.string().min(1),
});
export type ISandboxSummary = z.infer<typeof zSandboxSummary>;

export const zCreateSandboxInput = z.object({
  name: z.string().min(1).max(80),
});
export type ICreateSandboxInput = z.infer<typeof zCreateSandboxInput>;

export const zLinkSandboxInput = z.object({
  sandboxId: z.string().min(1),
});
export type ILinkSandboxInput = z.infer<typeof zLinkSandboxInput>;
