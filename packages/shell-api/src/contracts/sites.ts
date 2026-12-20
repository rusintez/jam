import { z } from "zod";
import { zTimestamp } from "./tenancy";

export const zSite = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  projectId: z.string().nullable(),
  threadId: z.string().nullable(),
  threadTitle: z.string().nullable(),
  sandboxId: z.string().min(1),
  slug: z.string().min(1),
  port: z.number().int().min(1).max(65535),
  title: z.string().min(1),
  url: z.string().min(1),
  createdBy: z.string().min(1),
  creatorName: z.string(),
  archivedAt: zTimestamp.nullable().optional(),
  createdAt: zTimestamp,
  updatedAt: zTimestamp,
});
export type ISite = z.infer<typeof zSite>;

export const zSiteList = z.object({
  sites: z.array(zSite),
});
export type ISiteList = z.infer<typeof zSiteList>;

export const zSiteInput = z.object({
  port: z.number().int().min(1024).max(65535),
  slug: z.string().trim().min(1).max(63).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  threadId: z.string().min(1).optional(),
  sandboxId: z.string().min(1).optional(),
});
export type ISiteInput = z.infer<typeof zSiteInput>;

export const zSiteUpdateInput = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  slug: z.string().trim().min(1).max(63).optional(),
});
export type ISiteUpdateInput = z.infer<typeof zSiteUpdateInput>;
