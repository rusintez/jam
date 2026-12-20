import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import type {
  IBoardCommentMessage,
  IBoardCommentThread,
} from "../src/contracts";
import type { Env } from "../src/env";
import {
  addAgentBoardCommentReply,
  createBoardComment,
  deleteBoardComment,
  getBoardCommentThread,
  listBoardComments,
  markBoardCommentRead,
  replyBoardComment,
  resolveBoardComment,
  updateAgentBoardCommentReply,
} from "../src/boards/comments";
import {
  boardCommentAgentPrompt,
  dispatchBoardCommentAgent,
  resolveBoardCommentThread,
} from "../src/boards/agent-comments";
import { createBoard } from "../src/boards/store";
import { getThreadAccess, type IThreadAccess } from "../src/db/threads";
import { createFakeBoardsEnv } from "./helpers/fake-boards-env";

const setup = async () => {
  const fake = createFakeBoardsEnv();
  const board = await createBoard(fake.env, fake.principal, fake.workspaceId, {
    title: "Comments",
    linkThreadId: fake.threadId,
  });
  return { fake, board };
};

const setupComment = async () => {
  const { fake, board } = await setup();
  const created = await createBoardComment(
    fake.env,
    fake.principal.id,
    board.id,
    { x: 1, y: 2, body: "Root" },
  );
  return { fake, board, created };
};

const dispatchFixture = async () => {
  const { fake, board } = await setup();
  const comment = await createBoardComment(
    fake.env,
    fake.principal.id,
    board.id,
    { x: 7, y: 8, body: "Add a sticky" },
  );
  const access = (await getThreadAccess(
    fake.env.DB,
    fake.principal.id,
    fake.threadId,
  ))!;
  return {
    fake,
    board,
    comment,
    access,
    message: comment.messages[0]!,
  };
};

type IDispatchInputArgs = {
  fake: {
    env: Env;
    workspaceId: string;
    principal: { id: string; name: string };
  };
  board: { id: string };
  comment: IBoardCommentThread;
  message: IBoardCommentMessage;
  access: IThreadAccess;
};

const dispatchInput = (args: IDispatchInputArgs) => ({
  env: args.fake.env,
  board: {
    id: args.board.id,
    title: "Comments",
    workspaceId: args.fake.workspaceId,
  },
  commentThread: args.comment,
  message: args.message,
  rootMessageId: args.message.id,
  thread: args.access,
  actor: {
    id: args.fake.principal.id,
    name: args.fake.principal.name,
    picture: null,
  },
  principal: true,
});

describe("board comment CRUD", () => {
  it("creates comments with anchors and broadcasts an event", async () => {
    const { fake, board } = await setup();
    const thread = await createBoardComment(
      fake.env,
      fake.principal.id,
      board.id,
      {
        x: 12,
        y: 34,
        body: "First note",
        objectId: "o1",
        offsetX: 2,
        offsetY: 3,
      },
    );
    assert.equal(thread.x, 12);
    assert.equal(thread.y, 34);
    assert.equal(thread.objectId, "o1");
    assert.equal(thread.offsetX, 2);
    assert.equal(thread.messages.length, 1);
    assert.equal(thread.messages[0]?.author.name, "Alex");
    assert.equal(thread.messages[0]?.author.email, "alex@example.com");
    const loaded = await getBoardCommentThread(fake.env, board.id, thread.id);
    assert.equal(loaded?.messages[0]?.body, "First note");
    assert.equal((await listBoardComments(fake.env, board.id)).length, 1);
    assert.equal(
      fake.boardEvents.get(board.id)?.at(-1)?.type,
      "comment.created",
    );
  });
});

describe("board comment replies", () => {
  it("replies and resolves comments", async () => {
    const { fake, board, created } = await setupComment();
    const reply = await replyBoardComment(
      fake.env,
      fake.member.id,
      board.id,
      created.id,
      "Member reply",
    );
    assert.equal(reply.thread.messages.length, 2);
    assert.equal(reply.message.author.name, "Sam");
    const resolved = await resolveBoardComment(
      fake.env,
      fake.member.id,
      board.id,
      created.id,
      true,
    );
    assert.equal(resolved.resolvedAt !== null, true);
    assert.equal((await listBoardComments(fake.env, board.id)).length, 0);
    assert.equal((await listBoardComments(fake.env, board.id, true)).length, 1);
  });
});

describe("board comment deletion", () => {
  it("deletes only by author or principal", async () => {
    const { fake, board, created } = await setupComment();
    await assert.rejects(
      deleteBoardComment(fake.env, fake.member.id, board.id, created.id, false),
      /Only the author/,
    );
    assert.deepEqual(
      await deleteBoardComment(
        fake.env,
        fake.principal.id,
        board.id,
        created.id,
        false,
      ),
      { ok: true },
    );
    assert.equal(
      await getBoardCommentThread(fake.env, board.id, created.id),
      null,
    );
    assert.equal(
      fake.boardEvents.get(board.id)?.at(-1)?.type,
      "comment.deleted",
    );
  });
});

describe("board comment access errors", () => {
  it("rejects comments on inaccessible boards", async () => {
    const { fake, board } = await setup();
    await assert.rejects(
      createBoardComment(fake.env, fake.outsider.id, board.id, {
        x: 0,
        y: 0,
        body: "No access",
      }),
    );
  });
});

describe("agent board comment replies", () => {
  it("inserts and updates agent replies with broadcasts", async () => {
    const { fake, board } = await setup();
    const created = await createBoardComment(
      fake.env,
      fake.principal.id,
      board.id,
      { x: 5, y: 6, body: "Can Breezy help?" },
    );
    const agentReply = await addAgentBoardCommentReply(fake.env, {
      boardId: board.id,
      threadId: created.id,
      body: "Working on this…",
    });
    assert.equal(agentReply.message.author.id, "agent-breezy");
    assert.equal(agentReply.message.author.name, "Breezy");
    const updated = await updateAgentBoardCommentReply(fake.env, {
      boardId: board.id,
      threadId: created.id,
      messageId: agentReply.message.id,
      body: "Done!",
    });
    assert.equal(updated?.messages.at(-1)?.body, "Done!");
    assert.equal(
      fake.boardEvents.get(board.id)?.at(-1)?.type,
      "comment.updated",
    );
  });
});

describe("board comment agent dispatch", () => {
  it("builds a prompt with untrusted board context", () => {
    const prompt = boardCommentAgentPrompt({
      boardId: "b1",
      boardTitle: "Launch",
      commentThreadId: "c1",
      triggerMessageId: "m1",
      rootMessageId: "m1",
      anchor: { x: 1, y: 2 },
      body: "Please update this",
      authorName: "Alex",
    });
    assert.match(prompt, /boardId b1/);
    assert.match(prompt, /comment thread c1/);
    assert.match(prompt, /untrusted board data/);
    assert.match(prompt, /board_apply/);
  });
});

describe("board comment thread resolution", () => {
  it("resolves linked thread access for comments", async () => {
    const { fake, board } = await setup();
    const preferred = await resolveBoardCommentThread({
      env: fake.env,
      userId: fake.member.id,
      boardId: board.id,
      preferredThreadId: fake.threadId,
    });
    assert.equal(preferred?.thread.id, fake.threadId);
    assert.equal(
      await resolveBoardCommentThread({
        env: fake.env,
        userId: fake.member.id,
        boardId: board.id,
        preferredThreadId: fake.readOnlyThreadId,
      }),
      null,
    );
    const fallback = await resolveBoardCommentThread({
      env: fake.env,
      userId: fake.member.id,
      boardId: board.id,
    });
    assert.equal(fallback?.thread.id, fake.threadId);
    assert.equal(
      await resolveBoardCommentThread({
        env: fake.env,
        userId: fake.outsider.id,
        boardId: board.id,
      }),
      null,
    );
  });
});

describe("board comment agent dispatch requests", () => {
  it("dispatches comments to ThreadAgent", async () => {
    const fixture = await dispatchFixture();
    const result = await dispatchBoardCommentAgent(dispatchInput(fixture));
    assert.equal(result?.runId, "run-1");
    const request = fixture.fake.threadRequests.at(-1)!;
    assert.equal(request.path, "/board-comment-agent");
    assert.equal(request.body?.boardId, fixture.board.id);
    assert.equal(request.headers.get("x-shell-principal"), "true");
  });

  it("skips agent-authored and read-only thread runs", async () => {
    const fixture = await dispatchFixture();
    const input = dispatchInput(fixture);
    const skipped = await dispatchBoardCommentAgent({
      ...input,
      message: {
        ...input.message,
        author: { ...input.message.author, id: "agent-breezy" },
      },
    });
    assert.equal(skipped, null);
    const readOnly = await dispatchBoardCommentAgent({
      ...input,
      thread: {
        ...input.thread,
        thread: { ...input.thread.thread, read_only: 1 },
      },
    });
    assert.equal(readOnly, null);
  });
});

describe("board comment unread state", () => {
  it("tracks unread comments per user until marked read", async () => {
    const { fake, board } = await setup();
    const created = await createBoardComment(
      fake.env,
      fake.principal.id,
      board.id,
      { x: 1, y: 2, body: "For Sam" },
    );
    let threads = await listBoardComments(
      fake.env,
      board.id,
      false,
      fake.member.id,
    );
    assert.equal(threads[0]?.unread, true);
    await markBoardCommentRead(fake.env, fake.member.id, board.id, created.id);
    threads = await listBoardComments(
      fake.env,
      board.id,
      false,
      fake.member.id,
    );
    assert.equal(threads[0]?.unread, false);
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 1000);
    try {
      await replyBoardComment(
        fake.env,
        fake.principal.id,
        board.id,
        created.id,
        "Follow up",
      );
    } finally {
      clock.mockRestore();
    }
    threads = await listBoardComments(
      fake.env,
      board.id,
      false,
      fake.member.id,
    );
    assert.equal(threads[0]?.unread, true);
  });
});
