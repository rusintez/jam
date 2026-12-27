import { z } from "zod";
import { zArtifactType } from "./artifacts";
import { zFilePart } from "./files";
import { zWidget } from "./widgets";
import { zTimestamp } from "./tenancy";

export const zTextPart = z.object({
  type: z.literal("text"),
  text: z.string(),
});

export const zMarkdownPart = z.object({
  type: z.literal("markdown"),
  markdown: z.string(),
});

export const zThoughtPart = z.object({
  type: z.literal("thought"),
  text: z.string(),
  status: z.enum(["streaming", "done"]).default("done"),
});

export const zProgressPart = z.object({
  type: z.literal("progress"),
  text: z.string(),
  percent: z.number().min(0).max(100).optional(),
});

export const zSource = z.object({
  url: z.string().min(1),
  title: z.string(),
  snippet: z.string().optional(),
  publishedAt: z.string().optional(),
});
export type ISource = z.infer<typeof zSource>;

export const zChangedFile = z.object({
  path: z.string().min(1),
  change: z.enum(["created", "modified", "deleted"]),
  sandboxId: z.string().min(1).optional(),
  sandboxName: z.string().min(1).optional(),
});
export type IChangedFile = z.infer<typeof zChangedFile>;

export const zToolPart = z.object({
  type: z.literal("tool"),
  callId: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(["running", "done", "error"]),
  input: z.string().optional(),
  output: z.string().optional(),
  sources: z.array(zSource).optional(),
  changedFiles: z.array(zChangedFile).optional(),
});

export const zApprovalPart = z.object({
  type: z.literal("approval_request"),
  approvalId: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  status: z.enum(["pending", "approved", "denied", "expired", "cancelled"]),
  toolName: z.string().min(1).optional(),
  risk: z.enum(["destructive", "external", "write"]).optional(),
  argsPreview: z.string().optional(),
  requestedAt: zTimestamp.optional(),
  expiresAt: zTimestamp.optional(),
  decidedBy: z.string().nullable().optional(),
  decidedAt: zTimestamp.nullable().optional(),
  reason: z.string().nullable().optional(),
});
export type IApprovalPart = z.infer<typeof zApprovalPart>;

export const zApprovalDecisionInput = z.object({
  decision: z.enum(["approved", "denied"]),
  reason: z.string().trim().max(500).optional(),
});
export type IApprovalDecisionInput = z.infer<typeof zApprovalDecisionInput>;

export const zArtifactKind = z.union([
  zArtifactType,
  z.enum(["jam_board", "image"]),
]);

export const zArtifactPart = z.object({
  type: z.literal("artifact"),
  studioUserId: z.string().min(1).optional(),
  id: z.string().min(1),
  kind: zArtifactKind,
  title: z.string(),
  url: z.string().optional(),
  mimeType: z.string().optional(),
  file: zFilePart.optional(),
});

export const zResourceCardPart = z.object({
  type: z.literal("resource_card"),
  resourceId: z.string().min(1),
  title: z.string(),
  kind: z.string().min(1),
});

/** Mention targets: a thread collaborator or a Library resource (no secrets). */
export const zMentionKind = z.enum([
  "user",
  "site",
  "design",
  "jam_board",
  "file",
  "skill",
  "connector",
  "mailbox",
  "sandbox",
  "computer",
  "other",
]);
export type IMentionKind = z.infer<typeof zMentionKind>;

export const zMentionPart = z.object({
  type: z.literal("mention"),
  kind: zMentionKind,
  id: z.string().min(1),
  label: z.string().min(1).max(160),
});
export type IMentionPart = z.infer<typeof zMentionPart>;

export const zJamBoardEmbedPart = z.object({
  type: z.literal("jam_board_embed"),
  resourceId: z.string().min(1),
  title: z.string().optional(),
});

export const zWidgetPart = z.object({
  type: z.literal("widget"),
  widget: zWidget,
});
export type IWidgetPart = z.infer<typeof zWidgetPart>;

export const zSystemPart = z.object({
  type: z.literal("system"),
  text: z.string().min(1),
  event: z.string().min(1).max(80).optional(),
});
export type ISystemPart = z.infer<typeof zSystemPart>;

export const zMessagePart = z.discriminatedUnion("type", [
  zTextPart,
  zMentionPart,
  zMarkdownPart,
  zThoughtPart,
  zProgressPart,
  zToolPart,
  zApprovalPart,
  zArtifactPart,
  zResourceCardPart,
  zJamBoardEmbedPart,
  zFilePart,
  zWidgetPart,
  zSystemPart,
]);
export type IMessagePart = z.infer<typeof zMessagePart>;

export const zAuthorKind = z.enum(["user", "agent", "system", "imported"]);
export type IAuthorKind = z.infer<typeof zAuthorKind>;

export const zThreadMessage = z.object({
  id: z.string().min(1),
  threadId: z.string().min(1),
  seq: z.number().int().nonnegative(),
  authorKind: zAuthorKind,
  authorId: z.string().nullable(),
  authorName: z.string(),
  authorPicture: z.string().nullable().optional(),
  parts: z.array(zMessagePart),
  runId: z.string().nullable().optional(),
  clientMutationId: z.string().min(1).optional(),
  createdAt: zTimestamp,
});
export type IThreadMessage = z.infer<typeof zThreadMessage>;

export const zSendMessageInput = z.object({
  clientMutationId: z.string().min(1),
  parts: z.array(zMessagePart).min(1),
});
export type ISendMessageInput = z.infer<typeof zSendMessageInput>;

export const zSendMessageResult = z.object({
  clientMutationId: z.string().min(1),
  messageId: z.string().min(1),
  seq: z.number().int().nonnegative(),
});
export type ISendMessageResult = z.infer<typeof zSendMessageResult>;

export const zRunStatus = z.enum([
  "queued",
  "running",
  "completed",
  "error",
  "aborted",
]);
export type IRunStatus = z.infer<typeof zRunStatus>;

export const zTokenUsage = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  cacheReadTokens: z.number().int().nonnegative(),
  cacheWriteTokens: z.number().int().nonnegative(),
  reasoningTokens: z.number().int().nonnegative().optional(),
  totalTokens: z.number().int().nonnegative(),
  costUsd: z.number().nonnegative().optional(),
  modelId: z.string().min(1).optional(),
  contextWindow: z.number().int().positive().optional(),
});
export type ITokenUsage = z.infer<typeof zTokenUsage>;

export const zThreadRun = z.object({
  id: z.string().min(1),
  threadId: z.string().min(1),
  requestId: z.string().nullable().optional(),
  status: zRunStatus,
  startedAt: zTimestamp,
  finishedAt: zTimestamp.nullable().optional(),
  error: z.string().nullable().optional(),
  parts: z.array(zMessagePart),
  usage: zTokenUsage.optional(),
});
export type IThreadRun = z.infer<typeof zThreadRun>;
