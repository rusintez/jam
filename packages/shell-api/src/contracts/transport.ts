import { z } from "zod";
import {
  zArtifactPart,
  zApprovalPart,
  zMessagePart,
  zProgressPart,
  zThoughtPart,
  zThreadMessage,
  zThreadRun,
  zTokenUsage,
  zToolPart,
} from "./messages";
import { zThreadPlan } from "./plan";
import { zInboxRow, zProject, zThreadSummary, zWorkspace } from "./threads";
import { zResource, zThreadResourceLink } from "./resources";
import { zArtifactComment } from "./artifacts";

export const zPresenceUser = z.object({
  userId: z.string().min(1),
  name: z.string(),
  picture: z.string().nullable().optional(),
  color: z.string().optional(),
});
export type IPresenceUser = z.infer<typeof zPresenceUser>;

export const zThreadMessagePage = z.object({
  messages: z.array(zThreadMessage),
  nextBefore: z.number().int().nonnegative().nullable(),
});
export type IThreadMessagePage = z.infer<typeof zThreadMessagePage>;

export const zThreadSnapshot = z.object({
  thread: zThreadSummary,
  seq: z.number().int().nonnegative(),
  messages: z.array(zThreadMessage),
  messagePage: z
    .object({
      nextBefore: z.number().int().nonnegative().nullable(),
    })
    .optional(),
  runs: z.array(zThreadRun),
  resourceLinks: z.array(zThreadResourceLink),
  presence: z.array(zPresenceUser),
  plan: zThreadPlan.optional(),
});
export type IThreadSnapshot = z.infer<typeof zThreadSnapshot>;

export const zClientFrame = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("subscribe"),
    after: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal("send_message"),
    clientMutationId: z.string().min(1),
    parts: z.array(zMessagePart).min(1),
  }),
  z.object({ type: z.literal("cancel_run"), runId: z.string().min(1) }),
  z.object({
    type: z.literal("resolve_approval"),
    approvalId: z.string().min(1),
    decision: z.enum(["approved", "denied"]),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({ type: z.literal("presence"), state: z.string().max(120) }),
]);
export type IClientFrame = z.infer<typeof zClientFrame>;

const eventBase = { seq: z.number().int().nonnegative() };

export const zThreadEvent = z.discriminatedUnion("type", [
  z.object({
    ...eventBase,
    type: z.literal("snapshot"),
    snapshot: zThreadSnapshot,
  }),
  z.object({
    ...eventBase,
    type: z.literal("message.created"),
    message: zThreadMessage,
  }),
  z.object({
    ...eventBase,
    type: z.literal("message.updated"),
    message: zThreadMessage,
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.started"),
    runId: z.string().min(1),
    requestId: z.string().nullable().optional(),
    startedAt: z.number().int().nonnegative(),
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.thought"),
    runId: z.string().min(1),
    part: zThoughtPart,
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.progress"),
    runId: z.string().min(1),
    part: zProgressPart,
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.tool"),
    runId: z.string().min(1),
    part: zToolPart,
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.approval_requested"),
    runId: z.string().min(1),
    part: zApprovalPart,
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.approval_resolved"),
    runId: z.string().min(1),
    part: zApprovalPart,
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.artifact"),
    runId: z.string().min(1),
    part: zArtifactPart,
  }),
  z.object({
    ...eventBase,
    type: z.literal("artifact.comment.created"),
    comment: zArtifactComment,
  }),
  z.object({
    ...eventBase,
    type: z.literal("artifact.comment.updated"),
    comment: zArtifactComment,
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.completed"),
    runId: z.string().min(1),
    finishedAt: z.number().int().nonnegative(),
    usage: zTokenUsage.optional(),
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.error"),
    runId: z.string().min(1),
    error: z.string(),
    finishedAt: z.number().int().nonnegative(),
    usage: zTokenUsage.optional(),
  }),
  z.object({
    ...eventBase,
    type: z.literal("run.aborted"),
    runId: z.string().min(1),
    finishedAt: z.number().int().nonnegative(),
    usage: zTokenUsage.optional(),
  }),
  z.object({
    ...eventBase,
    type: z.literal("presence.updated"),
    presence: z.array(zPresenceUser),
  }),
  z.object({
    ...eventBase,
    type: z.literal("thread.updated"),
    thread: zThreadSummary,
  }),
  z.object({
    ...eventBase,
    type: z.literal("thread.resources.updated"),
    resourceLinks: z.array(zThreadResourceLink),
  }),
  z.object({
    ...eventBase,
    type: z.literal("plan.updated"),
    plan: zThreadPlan,
  }),
]);
export type IThreadEvent = z.infer<typeof zThreadEvent>;

export const zWorkspaceEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("workspace.updated"), workspace: zWorkspace }),
  z.object({
    type: z.literal("workspace.deleted"),
    workspaceId: z.string().min(1),
  }),
  z.object({ type: z.literal("inbox.updated"), row: zInboxRow }),
  z.object({ type: z.literal("thread.updated"), thread: zThreadSummary }),
  z.object({
    type: z.literal("thread.deleted"),
    threadId: z.string().min(1),
  }),
  z.object({ type: z.literal("project.created"), project: zProject }),
  z.object({ type: z.literal("project.updated"), project: zProject }),
  z.object({
    type: z.literal("project.reordered"),
    workspaceId: z.string().min(1),
    projectIds: z.array(z.string().min(1)),
  }),
  z.object({
    type: z.literal("project.deleted"),
    projectId: z.string().min(1),
  }),
  z.object({ type: z.literal("resource.created"), resource: zResource }),
  z.object({ type: z.literal("resource.updated"), resource: zResource }),
  z.object({
    type: z.literal("resource.deleted"),
    resourceId: z.string().min(1),
  }),
  z.object({
    type: z.literal("invite.created"),
    inviteId: z.string().min(1),
    threadId: z.string().min(1),
    kind: z.enum(["email", "link"]),
    expiresAt: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal("invite.revoked"),
    inviteId: z.string().min(1),
  }),
  z.object({ type: z.literal("team.changed") }),
  z.object({ type: z.literal("workspace.refresh") }),
  z.object({
    type: z.literal("presence.updated"),
    presence: z.array(zPresenceUser),
  }),
]);
export type IWorkspaceEvent = z.infer<typeof zWorkspaceEvent>;

export const zAccountEvent = z.object({ type: z.literal("account.refresh") });
export type IAccountEvent = z.infer<typeof zAccountEvent>;

export const zWsError = z.object({
  type: z.literal("error"),
  code: z.string(),
  message: z.string(),
});
export type IWsError = z.infer<typeof zWsError>;
