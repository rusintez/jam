import { z } from "zod";
import { zBoardCreateInput, zBoardRenameInput } from "../contracts";
import {
  writeAudit,
  requireWorkspace,
  ensurePrincipal,
  type IMcpActor,
} from "../mcp/service/core";
import {
  defineTool,
  resolveWorkspaceId,
  workspaceInput,
  type IShellToolDefinition,
} from "../mcp/tools-base";
import {
  listBoardComments,
  replyBoardComment,
  resolveBoardComment,
} from "./comments";
import { applyBoardActions, zBoardActions } from "./commands";
import { boardOutline } from "./sense";
import {
  archiveBoard,
  createBoard,
  getBoardAccess,
  getBoardSnapshot,
  listBoards,
  mutateBoardSnapshot,
  renameBoard,
  toBoardSummary,
} from "./store";

const requireBoard = async (
  ctx: { env: Parameters<typeof getBoardAccess>[0]; actor: IMcpActor },
  boardId: string,
  write = false,
) => {
  const access = await getBoardAccess(ctx.env, ctx.actor.id, boardId);
  if (!access) throw new Error("Board not found or forbidden");
  if (write && access.role === "viewer") throw new Error("Forbidden");
  return access;
};

export const shellBoardTools: IShellToolDefinition[] = [
  defineTool({
    name: "list_boards",
    title: "List boards",
    description:
      "List Jam boards linked to a thread or accessible in the workspace (principal sees all workspace boards; members see shared boards).",
    replay: "safe",
    inputSchema: workspaceInput.extend({
      threadId: z.string().optional(),
    }),
    execute: async (ctx, args) => ({
      workspaceId: resolveWorkspaceId(ctx, args.workspaceId),
      boards: await listBoards(
        ctx.env,
        ctx.actor.id,
        resolveWorkspaceId(ctx, args.workspaceId),
        args.threadId,
      ),
    }),
  }),
  defineTool({
    name: "get_board",
    title: "Get board",
    description:
      "Get a board's metadata, access role, outline, and open comment threads.",
    replay: "safe",
    inputSchema: z.object({ boardId: z.string().min(1) }),
    execute: async (ctx, args) => {
      const access = await requireBoard(ctx, args.boardId);
      const data = await getBoardSnapshot(ctx.env, access.board.id);
      return {
        board: toBoardSummary(access.board, access.role),
        rev: data.rev,
        outline: data.snapshot ? boardOutline(data.snapshot, 60) : null,
        comments: await listBoardComments(ctx.env, access.board.id),
      };
    },
  }),
  defineTool({
    name: "board_apply",
    title: "Edit board",
    description:
      "Apply persistent edits to a Jam board using typed actions (add_sticky, add_shape, add_text, update_text, move_object, resize_object, delete_object, set_style, add_connector, update_connector, delete_connector, group_objects, set_title).",
    replay: "unsafe",
    inputSchema: z.object({
      boardId: z.string().min(1),
      actions: zBoardActions,
    }),
    execute: async (ctx, args) => {
      const access = await requireBoard(ctx, args.boardId, true);
      const result = await mutateBoardSnapshot(
        ctx.env,
        args.boardId,
        access.role,
        snapshot => applyBoardActions(snapshot, args.actions).snapshot,
      );
      await writeAudit(ctx.env, ctx.actor, {
        workspaceId: access.board.workspace_id,
        accountId: access.board.account_id,
        kind: "board.updated",
        data: {
          boardId: args.boardId,
          actionCount: args.actions.length,
          rev: result.rev,
        },
      });
      return {
        boardId: args.boardId,
        rev: result.rev,
        applied: args.actions.map(action => action.type),
        outline: boardOutline(result.snapshot, 40),
      };
    },
  }),
  defineTool({
    name: "board_comments",
    title: "List board comments",
    description: "List open (or all) comment threads on a board.",
    replay: "safe",
    inputSchema: z.object({
      boardId: z.string().min(1),
      includeResolved: z.boolean().optional(),
    }),
    execute: async (ctx, args) => {
      await requireBoard(ctx, args.boardId);
      return {
        boardId: args.boardId,
        threads: await listBoardComments(
          ctx.env,
          args.boardId,
          args.includeResolved ?? false,
        ),
      };
    },
  }),
  defineTool({
    name: "board_comment_reply",
    title: "Reply to board comment",
    description: "Reply to a Jam board comment thread.",
    replay: "unsafe",
    inputSchema: z.object({
      boardId: z.string().min(1),
      threadId: z.string().min(1),
      body: z.string().trim().min(1).max(2_000),
    }),
    execute: async (ctx, args) =>
      replyBoardComment(
        ctx.env,
        ctx.actor.id,
        args.boardId,
        args.threadId,
        args.body,
      ),
  }),
  defineTool({
    name: "board_resolve_comment",
    title: "Resolve board comment",
    description: "Resolve or reopen a Jam board comment thread.",
    replay: "unsafe",
    inputSchema: z.object({
      boardId: z.string().min(1),
      threadId: z.string().min(1),
      resolved: z.boolean().optional(),
    }),
    execute: async (ctx, args) =>
      resolveBoardComment(
        ctx.env,
        ctx.actor.id,
        args.boardId,
        args.threadId,
        args.resolved ?? true,
      ),
  }),
  defineTool({
    name: "create_board",
    title: "Create board",
    description:
      "Create a Jam board resource in the workspace (principal only), optionally linking it to a writable thread.",
    replay: "unsafe",
    inputSchema: workspaceInput.merge(zBoardCreateInput),
    execute: async (ctx, args) => {
      const workspaceId = resolveWorkspaceId(ctx, args.workspaceId);
      const access = await requireWorkspace(ctx.env, ctx.actor, workspaceId);
      ensurePrincipal(access);
      return createBoard(ctx.env, ctx.actor, workspaceId, {
        title: args.title,
        linkThreadId: args.linkThreadId,
        projectId: args.projectId,
        template: args.template,
      });
    },
  }),
  defineTool({
    name: "rename_board",
    title: "Rename board",
    description: "Rename a Jam board (principal only).",
    replay: "unsafe",
    inputSchema: z.object({
      boardId: z.string().min(1),
      title: zBoardRenameInput.shape.title,
    }),
    execute: async (ctx, args) =>
      renameBoard(ctx.env, ctx.actor, args.boardId, args.title),
  }),
  defineTool({
    name: "archive_board",
    title: "Archive board",
    description:
      "Archive a Jam board from Library and linked threads (principal only).",
    replay: "unsafe",
    inputSchema: z.object({ boardId: z.string().min(1) }),
    execute: async (ctx, args) =>
      archiveBoard(ctx.env, ctx.actor, args.boardId),
  }),
];
