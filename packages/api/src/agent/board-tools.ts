import type { IAgentAction } from "@uikit/protocol";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import type { Env } from "../env";
import {
  boardOutline,
  boardRead,
  boardRegion,
  boardSearch,
  readBoardCode,
} from "../board-sense";
import { readBoardComments } from "./tools/comments";
import { recall, remember } from "./tools/memory";
import { jsonResult, missingBoardResult } from "./tools/result";
import {
  boardCodeDefinition,
  boardCommentsDefinition,
  boardOutlineDefinition,
  boardReadDefinition,
  boardRegionDefinition,
  boardSearchDefinition,
  memoryDefinition,
  recallDefinition,
} from "./tool-schemas";

type SqlStorage = DurableObjectState["storage"]["sql"];
type SenseContext = Parameters<typeof boardOutline>[1];

export type IBoardToolsHost = {
  env: Env;
  docId: () => string | null;
  sql: () => SqlStorage;
  currentBoard: () => Promise<Parameters<typeof boardRead>[0] | null>;
  boardRev: () => number;
  pendingActions: () => IAgentAction[];
  sense: () => SenseContext;
};

const boardOutlineTool = (host: IBoardToolsHost): ToolRegistration => ({
  ...boardOutlineDefinition,
  execute: async args => {
    const board = await host.currentBoard();
    if (!board) return missingBoardResult();
    const limit = Number((args as { limit?: number }).limit ?? 30);
    return jsonResult({
      rev: host.boardRev(),
      queued: host.pendingActions().length,
      ...boardOutline(board, host.sense(), limit),
    });
  },
});

const boardReadTool = (host: IBoardToolsHost): ToolRegistration => ({
  ...boardReadDefinition,
  execute: async args => {
    const board = await host.currentBoard();
    if (!board) return missingBoardResult();
    const input = args as { ids?: string[]; fields?: string[] };
    const sense = host.sense();
    return jsonResult(
      boardRead(
        board,
        input.ids?.length ? input.ids : sense.selected,
        input.fields,
      ),
    );
  },
});

const boardSearchTool = (host: IBoardToolsHost): ToolRegistration => ({
  ...boardSearchDefinition,
  execute: async args => {
    const board = await host.currentBoard();
    if (!board) return missingBoardResult();
    const input = args as { query: string; limit?: number };
    return jsonResult(boardSearch(board, input.query, input.limit));
  },
});

const boardRegionTool = (host: IBoardToolsHost): ToolRegistration => ({
  ...boardRegionDefinition,
  execute: async args => {
    const board = await host.currentBoard();
    if (!board) return missingBoardResult();
    const input = args as {
      x: number;
      y: number;
      width: number;
      height: number;
      limit?: number;
    };
    return jsonResult(boardRegion(board, input, input.limit));
  },
});

const boardCodeTool = (host: IBoardToolsHost): ToolRegistration => ({
  ...boardCodeDefinition,
  execute: async args => {
    const board = await host.currentBoard();
    if (!board) return missingBoardResult();
    const input = args as { id: string; startLine?: number; endLine?: number };
    const page = readBoardCode(board, input.id, input.startLine, input.endLine);
    return page
      ? jsonResult(page)
      : {
          output: [
            { type: "text" as const, text: `No code block ${input.id}.` },
          ],
          isError: true,
        };
  },
});

const boardCommentsTool = (host: IBoardToolsHost): ToolRegistration => ({
  ...boardCommentsDefinition,
  execute: async args => {
    const data = await readBoardComments(host.env.DB, host.docId(), args);
    return data ? jsonResult(data) : missingBoardResult();
  },
});

export const createBoardTools = (host: IBoardToolsHost): ToolRegistration[] => [
  {
    ...memoryDefinition,
    execute: async args => remember(host.sql(), args),
  },
  {
    ...recallDefinition,
    execute: async args => recall(host.sql(), args),
  },
  boardOutlineTool(host),
  boardReadTool(host),
  boardSearchTool(host),
  boardRegionTool(host),
  boardCodeTool(host),
  boardCommentsTool(host),
];
