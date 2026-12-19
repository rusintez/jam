import { z } from "zod";
import { zTimestamp } from "./tenancy";

export const zAuthProviders = z.object({
  google: z.boolean(),
  dev: z.boolean(),
});
export type IAuthProviders = z.infer<typeof zAuthProviders>;

export const zUserSession = z.object({
  id: z.string().min(1),
  current: z.boolean(),
  device: z.string().min(1),
  createdAt: zTimestamp,
  expiresAt: zTimestamp,
  lastSeenAt: zTimestamp.nullable().optional(),
});
export type IUserSession = z.infer<typeof zUserSession>;

export const zUserSessions = z.object({
  sessions: z.array(zUserSession),
});
export type IUserSessions = z.infer<typeof zUserSessions>;

export const zInviteKind = z.enum(["email", "link"]);
export type IInviteKind = z.infer<typeof zInviteKind>;

export const zInvitePreviewStatus = z.enum(["pending", "accepted", "expired"]);
export type IInvitePreviewStatus = z.infer<typeof zInvitePreviewStatus>;

export const zInvitePreview = z.object({
  status: zInvitePreviewStatus,
  kind: zInviteKind,
  email: z.string().email().nullable(),
  threadTitle: z.string().min(1),
  workspaceName: z.string().min(1),
  inviterName: z.string(),
});
export type IInvitePreview = z.infer<typeof zInvitePreview>;

export const zInviteAcceptResult = z.object({
  threadId: z.string().min(1),
  workspaceId: z.string().min(1),
  threadTitle: z.string().min(1),
});
export type IInviteAcceptResult = z.infer<typeof zInviteAcceptResult>;

export const zInviteSummaryExtra = z.object({
  acceptUrl: z.string().min(1).optional(),
});
export type IInviteSummaryExtra = z.infer<typeof zInviteSummaryExtra>;
export const zInviteTimestamp = zTimestamp;
