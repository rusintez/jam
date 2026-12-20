import { z } from "zod";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import { listBoardComments } from "./comments";
import { boardOutline, boardRead, boardSearch } from "./sense";
import { listBoards } from "./store";
import {
  errorResult,
  jsonResult,
  optionalBoardId,
  resolveBoard,
  type IBoardToolDeps,
} from "./tool-shared";

const listBoardsTool = (deps: IBoardToolDeps): ToolRegistration => ({
  name: "list_boards",
  description:
    "List Jam boards linked to this thread (or accessible boards in the workspace for the principal).",
  parameters: z.toJSONSchema(z.object({}), { io: "input" }) as object,
  replay: "safe",
  execute: async () => {
    try {
      const boards = await listBoards(
        deps.env,
        deps.actor.id,
        deps.workspaceId,
        deps.threadId,
      );
      return jsonResult({ boards });
    } catch (error) {
      return errorResult("Could not list boards", error);
    }
  },
});

const outlineTool = (deps: IBoardToolDeps): ToolRegistration => ({
  name: "board_outline",
  description:
    "Get a compact outline of a board: title, object count, objects with geometry and text previews, and connectors. Defaults to the single board linked to this thread.",
  parameters: z.toJSONSchema(
    optionalBoardId.extend({
      limit: z.number().int().min(1).max(200).optional(),
    }),
    { io: "input" },
  ) as object,
  replay: "safe",
  execute: async args => {
    try {
      const input = args as { boardId?: string; limit?: number };
      const target = await resolveBoard(deps, input.boardId);
      return jsonResult({
        boardId: target.id,
        ...boardOutline(target.snapshot, input.limit ?? 40),
      });
    } catch (error) {
      return errorResult("Could not read board outline", error);
    }
  },
});

const readTool = (deps: IBoardToolDeps): ToolRegistration => ({
  name: "board_read",
  description:
    "Read board objects and connectors. Pass ids to read specific objects, or omit ids to read the whole board.",
  parameters: z.toJSONSchema(
    optionalBoardId.extend({
      ids: z.array(z.string().min(1)).max(100).optional(),
    }),
    { io: "input" },
  ) as object,
  replay: "safe",
  execute: async args => {
    try {
      const input = args as { boardId?: string; ids?: string[] };
      const target = await resolveBoard(deps, input.boardId);
      return jsonResult({
        boardId: target.id,
        ...boardRead(target.snapshot, input.ids),
      });
    } catch (error) {
      return errorResult("Could not read board", error);
    }
  },
});

const searchTool = (deps: IBoardToolDeps): ToolRegistration => ({
  name: "board_search",
  description:
    "Search object text on a board. Returns matching object ids, kinds, text previews, and positions.",
  parameters: z.toJSONSchema(
    optionalBoardId.extend({
      query: z.string().trim().min(1).max(200),
      limit: z.number().int().min(1).max(50).optional(),
    }),
    { io: "input" },
  ) as object,
  replay: "safe",
  execute: async args => {
    try {
      const input = args as { boardId?: string; query: string; limit?: number };
      const target = await resolveBoard(deps, input.boardId);
      return jsonResult({
        boardId: target.id,
        ...boardSearch(target.snapshot, input.query, input.limit ?? 20),
      });
    } catch (error) {
      return errorResult("Could not search board", error);
    }
  },
});

const commentsTool = (deps: IBoardToolDeps): ToolRegistration => ({
  name: "board_comments",
  description:
    "List open comment threads on a board. Set includeResolved to include resolved threads.",
  parameters: z.toJSONSchema(
    optionalBoardId.extend({ includeResolved: z.boolean().optional() }),
    { io: "input" },
  ) as object,
  replay: "safe",
  execute: async args => {
    try {
      const input = args as { boardId?: string; includeResolved?: boolean };
      const target = await resolveBoard(deps, input.boardId);
      const threads = await listBoardComments(
        deps.env,
        target.id,
        input.includeResolved ?? false,
      );
      return jsonResult({ boardId: target.id, threads });
    } catch (error) {
      return errorResult("Could not list board comments", error);
    }
  },
});

export const createBoardReadTools = (
  deps: IBoardToolDeps,
): ToolRegistration[] => [
  listBoardsTool(deps),
  outlineTool(deps),
  readTool(deps),
  searchTool(deps),
  commentsTool(deps),
];
