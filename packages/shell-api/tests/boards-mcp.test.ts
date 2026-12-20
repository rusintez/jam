import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { shellBoardTools } from "../src/boards/mcp";
import { createBoardComment } from "../src/boards/comments";
import { createBoard } from "../src/boards/store";
import type { IShellToolContext } from "../src/mcp/tools-base";
import { createFakeBoardsEnv } from "./helpers/fake-boards-env";

const setup = async () => {
  const fake = createFakeBoardsEnv();
  const board = await createBoard(fake.env, fake.principal, fake.workspaceId, {
    title: "MCP board",
    linkThreadId: fake.threadId,
  });
  const tools = new Map(shellBoardTools.map(tool => [tool.name, tool]));
  const ctx: IShellToolContext = {
    env: fake.env,
    actor: fake.principal,
    defaultWorkspaceId: fake.workspaceId,
  };
  return { fake, board, tools, ctx };
};

describe("board MCP read tools", () => {
  it("lists and gets boards with comments and outline", async () => {
    const { fake, board, tools, ctx } = await setup();
    await createBoardComment(fake.env, fake.principal.id, board.id, {
      x: 1,
      y: 2,
      body: "Open comment",
    });
    const listed = await tools
      .get("list_boards")!
      .execute(ctx, { threadId: fake.threadId });
    assert.match(JSON.stringify(listed), /MCP board/);
    const detail = await tools
      .get("get_board")!
      .execute(ctx, { boardId: board.id });
    assert.match(JSON.stringify(detail), /Open comment/);
  });

  it("lists comments and rejects inaccessible boards", async () => {
    const { fake, board, tools, ctx } = await setup();
    const comments = await tools
      .get("board_comments")!
      .execute(ctx, { boardId: board.id, includeResolved: true });
    assert.match(JSON.stringify(comments), /threads/);
    const outsiderCtx = { ...ctx, actor: fake.outsider };
    await assert.rejects(
      tools.get("get_board")!.execute(outsiderCtx, { boardId: board.id }),
      /Board not found/,
    );
  });
});

describe("board MCP write tools", () => {
  it("creates, edits, comments, renames, and archives boards", async () => {
    const { board, tools, ctx } = await setup();
    const created = await tools
      .get("create_board")!
      .execute(ctx, { title: "Created MCP", workspaceId: "ws-1" });
    assert.match(JSON.stringify(created), /Created MCP/);
    const applied = await tools.get("board_apply")!.execute(ctx, {
      boardId: board.id,
      actions: [{ type: "add_text", text: "Hello", x: 5, y: 6 }],
    });
    assert.match(JSON.stringify(applied), /add_text/);
    const comment = await createBoardComment(ctx.env, ctx.actor.id, board.id, {
      x: 3,
      y: 4,
      body: "MCP comment",
    });
    const replied = await tools.get("board_comment_reply")!.execute(ctx, {
      boardId: board.id,
      threadId: comment.id,
      body: "MCP reply",
    });
    assert.match(JSON.stringify(replied), /MCP reply/);
    const resolved = await tools
      .get("board_resolve_comment")!
      .execute(ctx, { boardId: board.id, threadId: comment.id });
    assert.match(JSON.stringify(resolved), /resolvedAt/);
    const renamed = await tools
      .get("rename_board")!
      .execute(ctx, { boardId: board.id, title: "Renamed MCP" });
    assert.match(JSON.stringify(renamed), /Renamed MCP/);
    const archived = await tools
      .get("archive_board")!
      .execute(ctx, { boardId: board.id });
    assert.match(JSON.stringify(archived), /archived/);
  });
});
