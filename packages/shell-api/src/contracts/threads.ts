import { z } from "zod";
import { zInviteKind } from "./auth";
import {
  zAccountMemberRole,
  zApprovalPolicy,
  zModelId,
  zThinkingLevel,
  zTimestamp,
} from "./tenancy";
import { zResource, zSandboxSummary } from "./resources";

export const zThreadKind = z.enum(["thread", "cos"]);
export type IThreadKind = z.infer<typeof zThreadKind>;
export const zThreadAgentStatus = z.enum(["working", "approval"]);
export type IThreadAgentStatus = z.infer<typeof zThreadAgentStatus>;
export const zThreadMode = z.enum(["plan", "build"]);
export type IThreadMode = z.infer<typeof zThreadMode>;

export const zCollaborator = z.object({
  userId: z.string().min(1),
  name: z.string(),
  picture: z.string().nullable().optional(),
});
export type ICollaborator = z.infer<typeof zCollaborator>;

export const zThreadSummary = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  projectId: z.string().nullable(),
  kind: zThreadKind,
  title: z.string(),
  readOnly: z.boolean(),
  agentStatus: zThreadAgentStatus.nullable().optional(),
  planMode: z.boolean().optional(),
  archivedAt: zTimestamp.nullable().optional(),
  createdBy: z.string().min(1),
  lastMessageAt: zTimestamp.nullable(),
  lastSummary: z.string().nullable(),
  lastAuthorName: z.string().nullable(),
  collaborators: z.array(zCollaborator),
  createdAt: zTimestamp,
  modelId: zModelId.optional(),
  thinkingLevel: zThinkingLevel.optional(),
});
export type IThreadSummary = z.infer<typeof zThreadSummary>;

export const zThreadSuggestions = z.object({
  suggestions: z.array(z.string().min(1).max(160)).max(3),
});
export type IThreadSuggestions = z.infer<typeof zThreadSuggestions>;

export const zProjectGlyph = z.enum([
  "folder",
  "briefcase",
  "code",
  "rocket",
  "palette",
  "book-open",
  "globe",
  "music",
  "camera",
  "heart",
  "star",
  "zap",
  "flask-conical",
  "layers",
  "database",
  "terminal",
  "shopping-bag",
  "graduation-cap",
  "wrench",
  "coffee",
]);
export type IProjectGlyph = z.infer<typeof zProjectGlyph>;

export const zProjectColor = z.enum([
  "gray",
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "violet",
  "pink",
]);
export type IProjectColor = z.infer<typeof zProjectColor>;

export const zProject = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  name: z.string().min(1),
  glyph: zProjectGlyph,
  color: zProjectColor,
  archivedAt: zTimestamp.nullable().optional(),
  createdAt: zTimestamp,
});
export type IProject = z.infer<typeof zProject>;

export const zProjectCreateInput = z.object({
  name: z.string().trim().min(1).max(80),
  glyph: zProjectGlyph.optional(),
  color: zProjectColor.optional(),
});
export type IProjectCreateInput = z.infer<typeof zProjectCreateInput>;

export const zProjectUpdateInput = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  glyph: zProjectGlyph.optional(),
  color: zProjectColor.optional(),
});
export type IProjectUpdateInput = z.infer<typeof zProjectUpdateInput>;

export const zInboxRow = z.object({
  threadId: z.string().min(1),
  workspaceId: z.string().min(1),
  threadTitle: z.string(),
  readOnly: z.boolean(),
  lastMessageAt: zTimestamp,
  lastSummary: z.string(),
  lastAuthorName: z.string().min(1),
});
export type IInboxRow = z.infer<typeof zInboxRow>;

export const zWorkspace = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  imageUrl: z.string().min(1).nullable().optional(),
  approvalPolicy: zApprovalPolicy.optional(),
  defaultModelId: zModelId.optional(),
  defaultThinkingLevel: zThinkingLevel.optional(),
});
export type IWorkspace = z.infer<typeof zWorkspace>;

export const zWorkspaceHome = z.object({
  workspace: zWorkspace,
  role: zAccountMemberRole,
  cosThreadId: z.string().min(1).nullable().optional(),
  projects: z.array(zProject),
  threads: z.array(zThreadSummary),
  inbox: z.array(zInboxRow),
  inboxReadThrough: z.record(z.string(), zTimestamp).optional(),
  sandboxes: z.array(zSandboxSummary),
  resources: z.array(zResource).optional(),
});
export type IWorkspaceHome = z.infer<typeof zWorkspaceHome>;

export const zCreateThreadInput = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().nullable().optional(),
  title: z.string().min(1).max(200),
  readOnly: z.boolean().optional(),
  sandboxIds: z.array(z.string().min(1)).optional(),
});
export type ICreateThreadInput = z.infer<typeof zCreateThreadInput>;

export const zUpdateThreadInput = z.object({
  title: z.string().min(1).max(200).optional(),
  projectId: z.string().nullable().optional(),
  readOnly: z.boolean().optional(),
});
export type IUpdateThreadInput = z.infer<typeof zUpdateThreadInput>;

export const zThreadModelInput = z.object({
  modelId: zModelId,
  thinkingLevel: zThinkingLevel,
});
export type IThreadModelInput = z.infer<typeof zThreadModelInput>;

export const zThreadModeInput = z.object({
  mode: zThreadMode,
});
export type IThreadModeInput = z.infer<typeof zThreadModeInput>;

export const zAddThreadMemberInput = z.object({
  userId: z.string().min(1),
});
export type IAddThreadMemberInput = z.infer<typeof zAddThreadMemberInput>;

export const zAddThreadMemberResult = z.object({
  added: z.boolean(),
  threadId: z.string().min(1),
  userId: z.string().min(1),
});
export type IAddThreadMemberResult = z.infer<typeof zAddThreadMemberResult>;

export const zRemoveThreadMemberResult = z.object({
  removed: z.boolean(),
  threadId: z.string().min(1),
  userId: z.string().min(1),
});
export type IRemoveThreadMemberResult = z.infer<
  typeof zRemoveThreadMemberResult
>;

export const zInviteInput = z.object({
  threadId: z.string().min(1),
  email: z.string().email().nullable().optional(),
  role: z.literal("member").default("member"),
});
export type IInviteInput = z.infer<typeof zInviteInput>;

export const zInviteStatus = z.enum(["pending", "accepted", "expired"]);
export type IInviteStatus = z.infer<typeof zInviteStatus>;

export const zInviteSummary = z.object({
  id: z.string().min(1),
  threadId: z.string().min(1),
  kind: zInviteKind,
  email: z.string().email().nullable(),
  status: zInviteStatus,
  expiresAt: zTimestamp,
  acceptUrl: z.string().min(1).optional(),
});
export type IInviteSummary = z.infer<typeof zInviteSummary>;
