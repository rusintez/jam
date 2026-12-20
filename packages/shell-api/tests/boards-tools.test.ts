import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createBoardComment } from "../src/boards/comments";
import {
  createBoardToolRegistrations,
  type IBoardToolDeps,
} from "../src/boards/tools";
import { createBoard, getBoardSnapshot, listBoards } from "../src/boards/store";
import { createFakeBoardsEnv } from "./helpers/fake-boards-env";

const withTools = async () => {
  const fake = createFakeBoardsEnv();
  const announced: string[] = [];
  const deps: IBoardToolDeps = {
    env: fake.env,
    actor: fake.principal,
    workspaceId: fake.workspaceId,
    threadId: fake.threadId,
    principal: true,
    threadReadOnly: false,
    announce: async board => {
      announced.push(board.id);
    },
  };
  const tools = new Map(
    createBoardToolRegistrations(deps).map(tool => [tool.name, tool]),
  );
  return { fake, deps, tools, announced };
};

const createLinked = async () => {
  const context = await withTools();
  const board = await createBoard(
    context.fake.env,
    context.fake.principal,
    context.fake.workspaceId,
    { title: "Tools board", linkThreadId: context.fake.threadId },
  );
  return { ...context, board };
};

describe("board read tools", () => {
  it("lists, outlines, reads, searches, and lists comments", async () => {
    const { fake, tools, board } = await createLinked();
    await createBoardComment(fake.env, fake.principal.id, board.id, {
      x: 1,
      y: 2,
      body: "Review this",
    });
    const apply = tools.get("board_apply")!;
    await apply.execute(
      {
        boardId: board.id,
        actions: [
          { type: "add_sticky", id: "o1", text: "Ship beta", x: 10, y: 20 },
        ],
      },
      {} as never,
      {} as never,
    );
    const listed = await tools
      .get("list_boards")!
      .execute({}, {} as never, {} as never);
    assert.match(JSON.stringify(listed), /Tools board/);
    const outline = await tools
      .get("board_outline")!
      .execute({}, {} as never, {} as never);
    assert.match(JSON.stringify(outline), /Ship beta/);
    const read = await tools
      .get("board_read")!
      .execute({ ids: ["o1"] }, {} as never, {} as never);
    assert.match(JSON.stringify(read), /o1/);
    const search = await tools
      .get("board_search")!
      .execute({ query: "beta" }, {} as never, {} as never);
    assert.match(JSON.stringify(search), /o1/);
    const comments = await tools
      .get("board_comments")!
      .execute({}, {} as never, {} as never);
    assert.match(JSON.stringify(comments), /Review this/);
  });
});

describe("board read tool errors", () => {
  it("reports missing or ambiguous linked boards", async () => {
    const { fake, tools } = await withTools();
    const missing = await tools
      .get("board_outline")!
      .execute({}, {} as never, {} as never);
    assert.match(JSON.stringify(missing), /No boards are linked/);
    const first = await createBoard(
      fake.env,
      fake.principal,
      fake.workspaceId,
      { title: "One", linkThreadId: fake.threadId },
    );
    await createBoard(fake.env, fake.principal, fake.workspaceId, {
      title: "Two",
      linkThreadId: fake.threadId,
    });
    const ambiguous = await tools
      .get("board_outline")!
      .execute({}, {} as never, {} as never);
    assert.match(JSON.stringify(ambiguous), /Pass boardId/);
    const picked = await tools
      .get("board_outline")!
      .execute({ boardId: first.id, limit: 1 }, {} as never, {} as never);
    assert.match(JSON.stringify(picked), /One/);
  });
});

describe("board write tools", () => {
  it("creates, edits, comments, replies, resolves, and audits", async () => {
    const { fake, tools, announced, board } = await createLinked();
    const created = await tools
      .get("board_create")!
      .execute({ title: "Created via tool" }, {} as never, {} as never);
    assert.match(JSON.stringify(created), /Created via tool/);
    assert.equal(announced.length, 1);
    const updated = await tools.get("board_apply")!.execute(
      {
        boardId: board.id,
        actions: [{ type: "set_title", title: "Edited" }],
      },
      {} as never,
      {} as never,
    );
    assert.match(JSON.stringify(updated), /set_title/);
    const snapshot = await getBoardSnapshot(fake.env, board.id);
    assert.equal(snapshot.snapshot?.doc.title, "Edited");
    const comment = await createBoardComment(
      fake.env,
      fake.principal.id,
      board.id,
      { x: 0, y: 0, body: "Question" },
    );
    const replied = await tools
      .get("board_comment_reply")!
      .execute(
        { boardId: board.id, threadId: comment.id, body: "Answer" },
        {} as never,
        {} as never,
      );
    assert.match(JSON.stringify(replied), /Answer/);
    const resolved = await tools
      .get("board_resolve_comment")!
      .execute(
        { boardId: board.id, threadId: comment.id },
        {} as never,
        {} as never,
      );
    assert.match(JSON.stringify(resolved), /resolvedAt/);
    const audit = fake.db.db
      .prepare("SELECT kind FROM audit_events WHERE kind = ?")
      .get("board.updated");
    assert.equal(Boolean(audit), true);
  });
});

describe("board write tool permissions", () => {
  it("rejects member creation and read-only thread writes", async () => {
    const { fake, deps, board } = await createLinked();
    const memberTools = new Map(
      createBoardToolRegistrations({ ...deps, actor: fake.member }).map(
        tool => [tool.name, tool],
      ),
    );
    const memberCreate = await memberTools
      .get("board_create")!
      .execute({ title: "Nope" }, {} as never, {} as never);
    assert.match(JSON.stringify(memberCreate), /Only the workspace principal/);
    const readOnlyDeps = { ...deps, threadReadOnly: true };
    const readOnlyTools = new Map(
      createBoardToolRegistrations(readOnlyDeps).map(tool => [tool.name, tool]),
    );
    const apply = await readOnlyTools
      .get("board_apply")!
      .execute(
        { boardId: board.id, actions: [{ type: "set_title", title: "No" }] },
        {} as never,
        {} as never,
      );
    assert.match(JSON.stringify(apply), /Thread is read-only/);
    const reply = await readOnlyTools
      .get("board_comment_reply")!
      .execute(
        { boardId: board.id, threadId: "x", body: "No" },
        {} as never,
        {} as never,
      );
    assert.match(JSON.stringify(reply), /Thread is read-only/);
  });
});

describe("board tool helper errors", () => {
  it("returns errors for failed creation and comment lookup", async () => {
    const { fake, deps, tools } = await createLinked();
    const noPrincipal = new Map(
      createBoardToolRegistrations({ ...deps, principal: false }).map(tool => [
        tool.name,
        tool,
      ]),
    );
    const failed = await noPrincipal
      .get("board_create")!
      .execute({ title: "Denied" }, {} as never, {} as never);
    assert.match(JSON.stringify(failed), /Could not create board/);
    const listed = await listBoards(
      fake.env,
      fake.principal.id,
      fake.workspaceId,
    );
    const replied = await tools
      .get("board_comment_reply")!
      .execute(
        { boardId: listed[0]!.id, threadId: "missing", body: "Hello" },
        {} as never,
        {} as never,
      );
    assert.match(JSON.stringify(replied), /Could not reply/);
  });
});
