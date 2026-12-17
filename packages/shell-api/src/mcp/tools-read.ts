import { z } from "zod";
import {
  listAuditEvents,
  listInvites,
  listLibrary,
  listTeammates,
  listThreads,
  listWorkspaces,
  readThread,
  searchThreads,
  workspaceDigest,
  workspaceOverview,
} from "./service/read";
import {
  getArtifactTool,
  listWorkspaceArtifactsTool,
} from "./service/artifacts";
import {
  defineTool,
  resolveWorkspaceId,
  workspaceInput,
  type IShellToolDefinition,
} from "./tools-base";

export const shellReadTools: IShellToolDefinition[] = [
  defineTool({
    name: "list_workspaces",
    title: "List workspaces",
    description:
      "List every workspace the signed-in user can access, with role and workspace id.",
    replay: "safe",
    inputSchema: z.object({}),
    execute: ctx => listWorkspaces(ctx.env, ctx.actor),
  }),
  defineTool({
    name: "get_workspace_overview",
    title: "Get workspace overview",
    description:
      "Get workspace details, projects, threads, inbox, sandboxes, resources, and (for principals) teammates and pending invites.",
    replay: "safe",
    inputSchema: workspaceInput,
    execute: (ctx, args) =>
      workspaceOverview(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
      ),
  }),
  defineTool({
    name: "get_workspace_digest",
    title: "Get workspace digest",
    description:
      "Get a compact digest of projects with their threads, unfiled threads, inbox replies, sandboxes, and resources for summaries and blocker triage.",
    replay: "safe",
    inputSchema: workspaceInput,
    execute: (ctx, args) =>
      workspaceDigest(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
      ),
  }),
  defineTool({
    name: "list_threads",
    title: "List threads",
    description:
      "List accessible threads in a workspace, optionally filtered by projectId.",
    replay: "safe",
    inputSchema: workspaceInput.extend({
      projectId: z.string().optional(),
    }),
    execute: (ctx, args) =>
      listThreads(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.projectId,
      ),
  }),
  defineTool({
    name: "read_thread",
    title: "Read thread",
    description:
      "Read a thread's recent messages, tool calls, collaborators, resource links, and recent runs.",
    replay: "safe",
    inputSchema: z.object({
      threadId: z.string().min(1),
      limit: z.number().int().min(1).max(100).optional(),
    }),
    execute: (ctx, args) =>
      readThread(ctx.env, ctx.actor, args.threadId, args.limit),
  }),
  defineTool({
    name: "search_threads",
    title: "Search threads",
    description:
      "Search accessible thread titles, summaries, and project names in a workspace.",
    replay: "safe",
    inputSchema: workspaceInput.extend({
      query: z.string().min(1),
      limit: z.number().int().min(1).max(50).optional(),
    }),
    execute: (ctx, args) =>
      searchThreads(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.query,
        args.limit,
      ),
  }),
  defineTool({
    name: "list_teammates",
    title: "List teammates",
    description:
      "List account teammates with user ids, names, emails, and roles (principal only).",
    replay: "safe",
    inputSchema: workspaceInput,
    execute: (ctx, args) =>
      listTeammates(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
      ),
  }),
  defineTool({
    name: "list_invites",
    title: "List pending invites",
    description:
      "List pending thread invites with invite ids, emails, thread ids, and expiry (principal only).",
    replay: "safe",
    inputSchema: workspaceInput,
    execute: (ctx, args) =>
      listInvites(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
      ),
  }),
  defineTool({
    name: "list_library",
    title: "List Library resources",
    description:
      "List workspace sandboxes and resources in the Library, including which threads each is linked to (principal only).",
    replay: "safe",
    inputSchema: workspaceInput,
    execute: (ctx, args) =>
      listLibrary(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
      ),
  }),
  defineTool({
    name: "list_audit_events",
    title: "List audit events",
    description:
      "List recent workspace audit events for changes made by users or agents (principal only).",
    replay: "safe",
    inputSchema: workspaceInput.extend({
      limit: z.number().int().min(1).max(100).optional(),
    }),
    execute: (ctx, args) =>
      listAuditEvents(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.limit,
      ),
  }),
  defineTool({
    name: "list_artifacts",
    title: "List artifacts",
    description:
      "List published Studio artifacts (sites, designs, docs) in a workspace, optionally filtered by threadId, projectId, or kind. Includes comment and version counts.",
    replay: "safe",
    inputSchema: workspaceInput.extend({
      threadId: z.string().optional(),
      projectId: z.string().optional(),
      kind: z.string().optional(),
    }),
    execute: (ctx, args) =>
      listWorkspaceArtifactsTool(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        {
          threadId: args.threadId,
          projectId: args.projectId,
          kind: args.kind,
        },
      ),
  }),
  defineTool({
    name: "get_artifact",
    title: "Get artifact",
    description:
      "Get an artifact's details, versions, preview URL, and comments (including open/resolved status).",
    replay: "safe",
    inputSchema: z.object({ artifactId: z.string().min(1) }),
    execute: (ctx, args) =>
      getArtifactTool(ctx.env, ctx.actor, args.artifactId),
  }),
];
