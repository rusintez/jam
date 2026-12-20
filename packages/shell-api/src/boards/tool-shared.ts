import { z } from "zod";
import type { IBoardSnapshot, IBoardSummary } from "../contracts";
import type { Env } from "../env";
import type { IMcpActor } from "../mcp/service/core";
import { getBoardSnapshot, listBoards, requireBoardAccess } from "./store";

export type IBoardToolDeps = {
  env: Env;
  actor: IMcpActor;
  workspaceId: string;
  threadId: string;
  principal: boolean;
  threadReadOnly: boolean;
  announce?: (board: IBoardSummary) => Promise<void> | void;
};

export const errorResult = (prefix: string, error: unknown) => ({
  isError: true,
  output: [
    {
      type: "text" as const,
      text: `${prefix}: ${error instanceof Error ? error.message : "unknown error"}`,
    },
  ],
});

export const jsonResult = (value: unknown) => ({
  output: [{ type: "text" as const, text: JSON.stringify(value) }],
});

export const optionalBoardId = z.object({
  boardId: z.string().min(1).optional(),
});

const emptySnapshot = (title: string): IBoardSnapshot => ({
  doc: {
    version: 1,
    title,
    objects: {},
    connectors: [],
    sizes: {},
    order: [],
  },
  positions: {},
});

export const resolveBoard = async (
  deps: IBoardToolDeps,
  boardId?: string,
): Promise<{ id: string; title: string; snapshot: IBoardSnapshot }> => {
  if (!boardId) {
    const linked = await listBoards(
      deps.env,
      deps.actor.id,
      deps.workspaceId,
      deps.threadId,
    );
    if (linked.length !== 1) {
      const names = linked
        .map(board => `${board.id} (${board.title})`)
        .join(", ");
      throw new Error(
        linked.length === 0
          ? "No boards are linked to this thread"
          : `Pass boardId; linked boards: ${names}`,
      );
    }
    const board = linked[0]!;
    const current = await getBoardSnapshot(deps.env, board.id);
    return {
      id: board.id,
      title: board.title,
      snapshot: current.snapshot ?? emptySnapshot(board.title),
    };
  }
  const access = await requireBoardAccess(deps.env, deps.actor.id, boardId);
  const current = await getBoardSnapshot(deps.env, boardId);
  return {
    id: boardId,
    title: access.board.title,
    snapshot: current.snapshot ?? emptySnapshot(access.board.title),
  };
};
