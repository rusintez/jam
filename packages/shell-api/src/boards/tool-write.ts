import { z } from "zod";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import { zBoardTemplate } from "../contracts";
import { writeAudit } from "../mcp/service/core";
import { replyBoardComment, resolveBoardComment } from "./comments";
import { applyBoardActions, zBoardActions } from "./commands";
import { boardOutline } from "./sense";
import { createBoard, mutateBoardSnapshot, requireBoardAccess } from "./store";
import { errorResult, jsonResult, type IBoardToolDeps } from "./tool-shared";

const applyTool = (deps: IBoardToolDeps): ToolRegistration => ({
  name: "board_apply",
  description:
    "Apply persistent board edits directly to the board document. Actions: add_sticky, add_shape, add_text, update_text, move_object, resize_object, delete_object, set_style, add_connector, update_connector, delete_connector, group_objects, set_title. Changes broadcast to open board tabs.",
  parameters: z.toJSONSchema(
    z.object({ boardId: z.string().min(1), actions: zBoardActions }),
    { io: "input" },
  ) as object,
  replay: "unsafe",
  execute: async args => {
    try {
      if (deps.threadReadOnly) throw new Error("Thread is read-only");
      const input = z
        .object({ boardId: z.string().min(1), actions: zBoardActions })
        .parse(args);
      const access = await requireBoardAccess(
        deps.env,
        deps.actor.id,
        input.boardId,
        true,
      );
      const result = await mutateBoardSnapshot(
        deps.env,
        input.boardId,
        access.role,
        snapshot => applyBoardActions(snapshot, input.actions).snapshot,
      );
      await writeAudit(deps.env, deps.actor, {
        workspaceId: deps.workspaceId,
        accountId: access.board.account_id,
        threadId: deps.threadId,
        kind: "board.updated",
        data: {
          boardId: input.boardId,
          actionCount: input.actions.length,
          rev: result.rev,
        },
      });
      return jsonResult({
        boardId: input.boardId,
        rev: result.rev,
        applied: input.actions.map(action => action.type),
        outline: boardOutline(result.snapshot, 30),
      });
    } catch (error) {
      return errorResult("Could not update board", error);
    }
  },
});

const replyTool = (deps: IBoardToolDeps): ToolRegistration => ({
  name: "board_comment_reply",
  description: "Reply to a board comment thread.",
  parameters: z.toJSONSchema(
    z.object({
      boardId: z.string().min(1),
      threadId: z.string().min(1),
      body: z.string().trim().min(1).max(2_000),
    }),
    { io: "input" },
  ) as object,
  replay: "unsafe",
  execute: async args => {
    try {
      if (deps.threadReadOnly) throw new Error("Thread is read-only");
      const input = z
        .object({
          boardId: z.string().min(1),
          threadId: z.string().min(1),
          body: z.string().trim().min(1).max(2_000),
        })
        .parse(args);
      const result = await replyBoardComment(
        deps.env,
        deps.actor.id,
        input.boardId,
        input.threadId,
        input.body,
      );
      return jsonResult({ thread: result.thread });
    } catch (error) {
      return errorResult("Could not reply to board comment", error);
    }
  },
});

const resolveTool = (deps: IBoardToolDeps): ToolRegistration => ({
  name: "board_resolve_comment",
  description: "Resolve or reopen a board comment thread.",
  parameters: z.toJSONSchema(
    z.object({
      boardId: z.string().min(1),
      threadId: z.string().min(1),
      resolved: z.boolean().optional(),
    }),
    { io: "input" },
  ) as object,
  replay: "unsafe",
  execute: async args => {
    try {
      if (deps.threadReadOnly) throw new Error("Thread is read-only");
      const input = z
        .object({
          boardId: z.string().min(1),
          threadId: z.string().min(1),
          resolved: z.boolean().optional(),
        })
        .parse(args);
      const thread = await resolveBoardComment(
        deps.env,
        deps.actor.id,
        input.boardId,
        input.threadId,
        input.resolved ?? true,
      );
      return jsonResult({ thread });
    } catch (error) {
      return errorResult("Could not update board comment", error);
    }
  },
});

const createTool = (deps: IBoardToolDeps): ToolRegistration => ({
  name: "board_create",
  description:
    "Create a new Jam board in this workspace and link it to this thread. Principal only.",
  parameters: z.toJSONSchema(
    z.object({
      title: z.string().trim().min(1).max(200).optional(),
      template: zBoardTemplate.optional(),
    }),
    { io: "input" },
  ) as object,
  replay: "unsafe",
  execute: async args => {
    try {
      if (!deps.principal) {
        throw new Error("Only the workspace principal can create boards");
      }
      if (deps.threadReadOnly) throw new Error("Thread is read-only");
      const input = z
        .object({
          title: z.string().trim().min(1).max(200).optional(),
          template: zBoardTemplate.optional(),
        })
        .parse(args);
      const board = await createBoard(deps.env, deps.actor, deps.workspaceId, {
        title: input.title,
        linkThreadId: deps.threadId,
        template: input.template,
      });
      await deps.announce?.(board);
      return jsonResult({ board });
    } catch (error) {
      return errorResult("Could not create board", error);
    }
  },
});

export const createBoardWriteTools = (
  deps: IBoardToolDeps,
): ToolRegistration[] => [
  applyTool(deps),
  replyTool(deps),
  resolveTool(deps),
  createTool(deps),
];
