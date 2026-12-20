import { z } from "zod";
import { zTimestamp } from "./tenancy";

export const zArtifactType = z.enum([
  "site",
  "deck",
  "doc",
  "design",
  "board",
  "file",
  "other",
]);
export type IArtifactType = z.infer<typeof zArtifactType>;

export const zArtifactAnchor = z.object({
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
  space: z.enum(["document", "viewport"]).optional(),
  selector: z.string().max(500).optional(),
  text: z.string().max(500).optional(),
  width: z.number().min(0).optional(),
  height: z.number().min(0).optional(),
});
export type IArtifactAnchor = z.infer<typeof zArtifactAnchor>;

export const zArtifactVersion = z.object({
  id: z.string().min(1),
  entryPath: z.string().min(1),
  fileCount: z.number().int().nonnegative(),
  sizeBytes: z.number().int().nonnegative(),
  previewUrl: z.string().min(1),
  createdBy: z.string().min(1),
  createdAt: z.number().int().nonnegative(),
});
export type IArtifactVersion = z.infer<typeof zArtifactVersion>;

export const zArtifactComment = z.object({
  id: z.string().min(1),
  artifactId: z.string().min(1),
  versionId: z.string().nullable(),
  threadId: z.string().min(1),
  parentId: z.string().nullable(),
  authorUserId: z.string().min(1),
  authorName: z.string(),
  body: z.string().min(1),
  anchor: zArtifactAnchor,
  status: z.enum(["open", "resolved"]),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});
export type IArtifactComment = z.infer<typeof zArtifactComment>;

export const zArtifactSummary = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  projectId: z.string().nullable(),
  threadId: z.string().min(1),
  threadTitle: z.string(),
  projectName: z.string().nullable(),
  kind: zArtifactType,
  title: z.string().min(1),
  currentVersionId: z.string().nullable(),
  previewUrl: z.string().nullable(),
  createdBy: z.string().min(1),
  creatorName: z.string(),
  archivedAt: zTimestamp.nullable().optional(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  commentCount: z.number().int().nonnegative(),
  openCommentCount: z.number().int().nonnegative(),
  versionCount: z.number().int().nonnegative(),
});
export type IArtifactSummary = z.infer<typeof zArtifactSummary>;

export const zArtifactDetail = z.object({
  artifact: zArtifactSummary,
  versions: z.array(zArtifactVersion),
  comments: z.array(zArtifactComment),
});
export type IArtifactDetail = z.infer<typeof zArtifactDetail>;

export const zArtifactList = z.object({
  artifacts: z.array(zArtifactSummary),
});
export type IArtifactList = z.infer<typeof zArtifactList>;

export const AGENT_AUTHOR_USER_ID = "agent-breezy";
export const AGENT_AUTHOR_NAME = "Breezy";
export const AGENT_MENTION_RE = /@(?:breezy|astra|claude)\b/i;
export const commentMentionsAgent = (body: string) =>
  AGENT_MENTION_RE.test(body);
export const tagCommentForAgent = (body: string) =>
  commentMentionsAgent(body) ? body.trim() : `@Breezy ${body.trim()}`;
export const shouldSendCommentToAgent = (input: {
  body: string;
  sendToAgent?: boolean;
}) => input.sendToAgent === true || commentMentionsAgent(input.body);

export const zArtifactCommentInput = z.object({
  body: z.string().trim().min(1).max(4000),
  parentId: z.string().min(1).optional(),
  versionId: z.string().min(1).optional(),
  anchor: zArtifactAnchor.optional(),
  sendToAgent: z.boolean().optional(),
});
export type IArtifactCommentInput = z.infer<typeof zArtifactCommentInput>;

export const zArtifactCommentUpdate = z.object({
  status: z.enum(["open", "resolved"]),
});
export type IArtifactCommentUpdate = z.infer<typeof zArtifactCommentUpdate>;

export const zArtifactRenameInput = z.object({
  title: z.string().trim().min(1).max(160),
});
export type IArtifactRenameInput = z.infer<typeof zArtifactRenameInput>;
