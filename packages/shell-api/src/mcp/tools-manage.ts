import { z } from "zod";
import {
  zArtifactAnchor,
  zProjectColor,
  zProjectGlyph,
  zResourceKind,
} from "../contracts";
import { renewThreadDownloadUrls } from "../files/renew";
import {
  createArtifactCommentTool,
  deleteArtifactTool,
  renameArtifactTool,
  updateArtifactCommentTool,
} from "./service/artifacts";
import {
  createProject,
  deleteProject,
  updateProject,
} from "./service/manage-projects";
import {
  addThreadMember,
  createInvite,
  removeThreadMember,
  removeWorkspaceMember,
  revokeInvite,
} from "./service/manage-access";
import {
  createSandbox,
  createResource,
  deleteResource,
  linkResourceToThread,
  unlinkResourceFromThread,
  updateResource,
} from "./service/manage-library";
import {
  createWorkspace,
  deleteWorkspace,
  renameWorkspace,
} from "../workspaces/management";
import {
  createThread,
  deleteThread,
  sendThreadMessage,
  updateThread,
} from "./service/manage-threads";
import {
  deleteWorkspaceSite,
  exposeWorkspaceSite,
  listWorkspaceSites,
  updateWorkspaceSite,
} from "./service/manage-sites";
import {
  defineTool,
  resolveWorkspaceId,
  workspaceInput,
  type IShellToolDefinition,
} from "./tools-base";

const linkAccessInput = z
  .object({
    inspect: z.boolean().optional(),
    use: z.boolean().optional(),
    write: z.boolean().optional(),
  })
  .optional();

export const shellManageTools: IShellToolDefinition[] = [
  defineTool({
    name: "create_project",
    title: "Create project",
    description: "Create a project in the workspace (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({
      name: z.string().min(1),
      glyph: zProjectGlyph.optional(),
      color: zProjectColor.optional(),
    }),
    execute: (ctx, args) =>
      createProject(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        { name: args.name, glyph: args.glyph, color: args.color },
      ),
  }),
  defineTool({
    name: "rename_project",
    title: "Update project",
    description:
      "Update a project's name, Lucide glyph, or palette color (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({
      projectId: z.string().min(1),
      name: z.string().min(1).optional(),
      glyph: zProjectGlyph.optional(),
      color: zProjectColor.optional(),
    }),
    execute: (ctx, args) =>
      updateProject(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.projectId,
        { name: args.name, glyph: args.glyph, color: args.color },
      ),
  }),
  defineTool({
    name: "delete_project",
    title: "Delete project",
    description:
      "Delete a project; its threads are moved to the top-level thread list, not deleted (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({ projectId: z.string().min(1) }),
    execute: (ctx, args) =>
      deleteProject(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.projectId,
      ),
  }),
  defineTool({
    name: "create_workspace",
    title: "Create workspace",
    description:
      "Create a new top-level workspace in the account with a default sandbox and CoS thread (principal only).",
    replay: "unsafe",
    inputSchema: z.object({ name: z.string().min(1) }),
    execute: (ctx, args) => createWorkspace(ctx.env, ctx.actor, args.name),
  }),
  defineTool({
    name: "rename_workspace",
    title: "Rename workspace",
    description: "Rename a workspace (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({ name: z.string().min(1) }),
    execute: (ctx, args) =>
      renameWorkspace(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.name,
      ),
  }),
  defineTool({
    name: "delete_workspace",
    title: "Delete workspace",
    description:
      "Delete a workspace and all its projects, threads, resources, artifacts, sites, files, and sandboxes. At least one other workspace must remain (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput,
    execute: (ctx, args) =>
      deleteWorkspace(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
      ),
  }),
  defineTool({
    name: "renew_download_url",
    title: "Renew attachment download URL",
    description:
      "Force fresh short-lived download URLs for attachments in a thread (or one fileId) when a model needs to re-fetch them.",
    replay: "unsafe",
    inputSchema: z.object({
      threadId: z.string().min(1),
      fileId: z.string().min(1).optional(),
    }),
    execute: (ctx, args) =>
      renewThreadDownloadUrls(ctx.env, ctx.actor.id, args),
  }),
  defineTool({
    name: "create_thread",
    title: "Create thread",
    description:
      "Create a new thread in a workspace with an optional project, readOnly flag, and sandbox ids (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({
      title: z.string().min(1),
      projectId: z.string().nullable().optional(),
      readOnly: z.boolean().optional(),
      sandboxIds: z.array(z.string()).optional(),
    }),
    execute: (ctx, args) =>
      createThread(ctx.env, ctx.actor, {
        workspaceId: resolveWorkspaceId(ctx, args.workspaceId),
        title: args.title,
        projectId: args.projectId,
        readOnly: args.readOnly,
        sandboxIds: args.sandboxIds,
      }),
  }),
  defineTool({
    name: "update_thread",
    title: "Update thread",
    description:
      "Update a thread's title, project (null for Unfiled), or readOnly flag (principal only).",
    replay: "unsafe",
    inputSchema: z.object({
      threadId: z.string().min(1),
      title: z.string().min(1).optional(),
      projectId: z.string().nullable().optional(),
      readOnly: z.boolean().optional(),
    }),
    execute: (ctx, args) =>
      updateThread(ctx.env, ctx.actor, {
        threadId: args.threadId,
        title: args.title,
        projectId: args.projectId,
        readOnly: args.readOnly,
      }),
  }),
  defineTool({
    name: "delete_thread",
    title: "Delete thread",
    description:
      "Delete a regular thread, its invites, and links. The CoS thread cannot be deleted (principal only).",
    replay: "unsafe",
    inputSchema: z.object({ threadId: z.string().min(1) }),
    execute: (ctx, args) => deleteThread(ctx.env, ctx.actor, args.threadId),
  }),
  defineTool({
    name: "send_thread_message",
    title: "Send thread message",
    description:
      "Send a message in a thread as the signed-in user; this starts an agent reply in that thread.",
    replay: "unsafe",
    inputSchema: z.object({
      threadId: z.string().min(1),
      text: z.string().min(1),
    }),
    execute: (ctx, args) =>
      sendThreadMessage(ctx.env, ctx.actor, args.threadId, args.text),
  }),
  defineTool({
    name: "add_thread_member",
    title: "Add teammate to thread",
    description:
      "Give an existing workspace member immediate access to a thread (principal only). Use list_teammates to find their userId.",
    replay: "unsafe",
    inputSchema: z.object({
      threadId: z.string().min(1),
      userId: z.string().min(1),
    }),
    execute: (ctx, args) =>
      addThreadMember(ctx.env, ctx.actor, args.threadId, args.userId),
  }),
  defineTool({
    name: "create_invite",
    title: "Invite teammate to thread",
    description:
      "Create an invite link for one thread (principal only). With email it is single-use and bound to that address; without email it is a reusable link anyone signed in can accept. Returns acceptUrl.",
    replay: "unsafe",
    inputSchema: z.object({
      threadId: z.string().min(1),
      email: z.string().nullish(),
    }),
    execute: (ctx, args) =>
      createInvite(ctx.env, ctx.actor, args.threadId, args.email),
  }),
  defineTool({
    name: "revoke_invite",
    title: "Revoke invite",
    description: "Revoke a pending invite (principal only).",
    replay: "unsafe",
    inputSchema: z.object({ inviteId: z.string().min(1) }),
    execute: (ctx, args) => revokeInvite(ctx.env, ctx.actor, args.inviteId),
  }),
  defineTool({
    name: "remove_thread_member",
    title: "Remove thread member",
    description:
      "Remove a teammate from one thread (principal only; cannot remove the account principal).",
    replay: "unsafe",
    inputSchema: z.object({
      threadId: z.string().min(1),
      userId: z.string().min(1),
    }),
    execute: (ctx, args) =>
      removeThreadMember(ctx.env, ctx.actor, args.threadId, args.userId),
  }),
  defineTool({
    name: "remove_workspace_member",
    title: "Remove workspace member",
    description:
      "Remove a teammate from the account/workspace and all its threads (principal only; cannot remove the account principal).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({ userId: z.string().min(1) }),
    execute: (ctx, args) =>
      removeWorkspaceMember(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.userId,
      ),
  }),
  defineTool({
    name: "create_resource",
    title: "Create Library resource",
    description:
      "Create a Library resource (site, skill, connector, jam_board, design, file, mailbox, vault, secret, computer, other) in the workspace (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({
      kind: zResourceKind,
      name: z.string().min(1),
      config: z.record(z.string(), z.unknown()).optional(),
    }),
    execute: (ctx, args) =>
      createResource(ctx.env, ctx.actor, {
        workspaceId: resolveWorkspaceId(ctx, args.workspaceId),
        kind: args.kind,
        name: args.name,
        config: args.config,
      }),
  }),
  defineTool({
    name: "update_resource",
    title: "Update Library resource",
    description:
      "Rename a Library resource or replace its config JSON (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({
      resourceId: z.string().min(1),
      name: z.string().min(1).optional(),
      config: z.record(z.string(), z.unknown()).optional(),
    }),
    execute: (ctx, args) =>
      updateResource(ctx.env, ctx.actor, {
        workspaceId: resolveWorkspaceId(ctx, args.workspaceId),
        resourceId: args.resourceId,
        name: args.name,
        config: args.config,
      }),
  }),
  defineTool({
    name: "delete_resource",
    title: "Delete Library resource",
    description:
      "Delete a non-sandbox Library resource and unlink it from threads (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({ resourceId: z.string().min(1) }),
    execute: (ctx, args) =>
      deleteResource(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.resourceId,
      ),
  }),
  defineTool({
    name: "link_resource",
    title: "Link resource to thread",
    description:
      "Link a Library resource or sandbox to a thread with inspect/use/write access (principal only).",
    replay: "unsafe",
    inputSchema: z.object({
      threadId: z.string().min(1),
      resourceId: z.string().min(1),
      access: linkAccessInput,
    }),
    execute: (ctx, args) =>
      linkResourceToThread(ctx.env, ctx.actor, {
        threadId: args.threadId,
        resourceId: args.resourceId,
        access: args.access,
      }),
  }),
  defineTool({
    name: "unlink_resource",
    title: "Unlink resource from thread",
    description: "Unlink a resource or sandbox from a thread (principal only).",
    replay: "unsafe",
    inputSchema: z.object({
      threadId: z.string().min(1),
      resourceId: z.string().min(1),
    }),
    execute: (ctx, args) =>
      unlinkResourceFromThread(
        ctx.env,
        ctx.actor,
        args.threadId,
        args.resourceId,
      ),
  }),
  defineTool({
    name: "create_sandbox",
    title: "Create sandbox",
    description:
      "Create and provision a new workspace sandbox resource (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({ name: z.string().min(1) }),
    execute: (ctx, args) =>
      createSandbox(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.name,
      ),
  }),
  defineTool({
    name: "list_workspace_sites",
    title: "List sites",
    description:
      "List exposed public sites in a workspace (slug, URL, port, source thread).",
    replay: "safe",
    inputSchema: workspaceInput,
    execute: (ctx, args) =>
      listWorkspaceSites(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
      ),
  }),
  defineTool({
    name: "expose_workspace_site",
    title: "Expose a sandbox port as a site",
    description:
      "Expose an already-listening HTTP/WebSocket port from a sandbox at https://<slug>.breezy.zsx.app (principal only). Provide threadId or sandboxId plus port; optional slug/title.",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({
      threadId: z.string().min(1).optional(),
      sandboxId: z.string().min(1).optional(),
      port: z.number().int().min(1024).max(65535),
      slug: z.string().trim().min(1).max(63).optional(),
      title: z.string().trim().min(1).max(160).optional(),
    }),
    execute: (ctx, args) =>
      exposeWorkspaceSite(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        {
          threadId: args.threadId,
          sandboxId: args.sandboxId,
          port: args.port,
          slug: args.slug,
          title: args.title,
        },
      ),
  }),
  defineTool({
    name: "update_site",
    title: "Update site",
    description:
      "Rename a site title or change its subdomain slug (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({
      siteId: z.string().min(1),
      title: z.string().trim().min(1).max(160).optional(),
      slug: z.string().trim().min(1).max(63).optional(),
    }),
    execute: (ctx, args) =>
      updateWorkspaceSite(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.siteId,
        { title: args.title, slug: args.slug },
      ),
  }),
  defineTool({
    name: "delete_site",
    title: "Delete site",
    description:
      "Remove a site exposure; the server process in the sandbox keeps running (principal only).",
    replay: "unsafe",
    inputSchema: workspaceInput.extend({ siteId: z.string().min(1) }),
    execute: (ctx, args) =>
      deleteWorkspaceSite(
        ctx.env,
        ctx.actor,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.siteId,
      ),
  }),
  defineTool({
    name: "rename_artifact",
    title: "Rename artifact",
    description: "Rename a Studio artifact (principal or artifact creator).",
    replay: "unsafe",
    inputSchema: z.object({
      artifactId: z.string().min(1),
      title: z.string().trim().min(1).max(160),
    }),
    execute: (ctx, args) =>
      renameArtifactTool(ctx.env, ctx.actor, args.artifactId, args.title),
  }),
  defineTool({
    name: "delete_artifact",
    title: "Delete artifact",
    description:
      "Delete a Studio artifact, its versions, stored files, and comments (principal or artifact creator).",
    replay: "unsafe",
    inputSchema: z.object({ artifactId: z.string().min(1) }),
    execute: (ctx, args) =>
      deleteArtifactTool(ctx.env, ctx.actor, args.artifactId),
  }),
  defineTool({
    name: "create_artifact_comment",
    title: "Comment on artifact",
    description:
      "Add a comment (optionally anchored to a viewport position or selector, or replying to a parent comment) on a Studio artifact.",
    replay: "unsafe",
    inputSchema: z.object({
      artifactId: z.string().min(1),
      body: z.string().trim().min(1).max(4000),
      parentId: z.string().min(1).optional(),
      versionId: z.string().min(1).optional(),
      anchor: zArtifactAnchor.optional(),
    }),
    execute: (ctx, args) =>
      createArtifactCommentTool(ctx.env, ctx.actor, {
        artifactId: args.artifactId,
        body: args.body,
        parentId: args.parentId,
        versionId: args.versionId,
        anchor: args.anchor,
      }),
  }),
  defineTool({
    name: "update_artifact_comment",
    title: "Update artifact comment status",
    description:
      "Resolve or reopen an artifact comment (principal or comment author).",
    replay: "unsafe",
    inputSchema: z.object({
      artifactId: z.string().min(1),
      commentId: z.string().min(1),
      status: z.enum(["open", "resolved"]),
    }),
    execute: (ctx, args) =>
      updateArtifactCommentTool(
        ctx.env,
        ctx.actor,
        args.artifactId,
        args.commentId,
        { status: args.status },
      ),
  }),
];
