import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import type {
  IBoardCommentThread,
  IBoardSnapshot,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../src/shell/transport/types";
import {
  createBoardCloud,
  createShellBoardRuntime,
} from "../src/shell/ui/studio/boardRuntime";

const snapshot: IBoardSnapshot = {
  doc: {
    version: 1,
    title: "Board",
    objects: {},
    connectors: [],
    sizes: {},
    order: [],
  },
  positions: {},
};

const commentThread: IBoardCommentThread = {
  id: "c1",
  x: 1,
  y: 2,
  createdAt: 1,
  updatedAt: 1,
  createdBy: "u1",
  resolvedAt: null,
  objectId: null,
  offsetX: null,
  offsetY: null,
  messages: [],
};

const makeTransport = () => {
  type Handlers = Parameters<NonNullable<IShellTransport["subscribeBoard"]>>[1];
  const captured: { handlers?: Handlers } = {};
  const close = vi.fn();
  const sendCursor = vi.fn();
  const subscribeBoard = vi.fn((_boardId: string, handlers: Handlers) => {
    captured.handlers = handlers;
    return { close, sendCursor };
  });
  const createBoardComment = vi.fn(async (_docId: string, _input: unknown) => ({
    thread: commentThread,
  }));
  const replyBoardComment = vi.fn(
    async (_docId: string, _threadId: string, _input: unknown) => ({
      message: {
        id: "m1",
        body: "Reply",
        createdAt: 1,
        author: { id: "u1", email: "u1@example.com", name: "Alex" },
      },
      thread: commentThread,
    }),
  );
  const markBoardCommentRead = vi.fn(async () => undefined);
  const listBoardComments = vi.fn(async () => ({ threads: [commentThread] }));
  const transport = {
    subscribeBoard,
    listBoardComments,
    listBoardVersions: vi.fn(async () => ({ versions: [] })),
    createBoardComment,
    replyBoardComment,
    resolveBoardComment: vi.fn(async () => commentThread),
    deleteBoardComment: vi.fn(async () => undefined),
    markBoardCommentRead,
  } as unknown as IShellTransport;
  return {
    transport,
    captured,
    close,
    sendCursor,
    subscribeBoard,
    createBoardComment,
    replyBoardComment,
    markBoardCommentRead,
    listBoardComments,
  };
};

describe("board runtime subscription hub", () => {
  it("multiplexes cloud and comment events over one socket", () => {
    const { transport, captured, close, sendCursor, subscribeBoard } =
      makeTransport();
    const cloud = createBoardCloud(transport);
    const comments = createShellBoardRuntime(transport, {
      threadId: "t1",
    }).comments!;
    const onChange = vi.fn();
    const onPresence = vi.fn();
    const onCursor = vi.fn();
    const onComment = vi.fn();
    const cloudSubscription = cloud.subscribe!(
      "b1",
      onChange,
      onPresence,
      onCursor,
    );
    const unsubscribe = comments.subscribe!("b1", onComment);
    assert.equal(subscribeBoard.mock.calls.length, 1);
    captured.handlers!.onSnapshot(snapshot as never, 3);
    captured.handlers!.onPresence?.([
      { clientId: "c1", name: "Alex", userId: "u1" },
    ]);
    captured.handlers!.onCursor?.({
      clientId: "c1",
      name: "Alex",
      editing: null,
      cursor: { x: 1, y: 2 },
    });
    captured.handlers!.onEvent?.({
      type: "comment.created",
      thread: commentThread,
    });
    assert.equal(onChange.mock.calls.length, 1);
    assert.equal(onPresence.mock.calls.length, 1);
    assert.equal(onCursor.mock.calls.length, 1);
    assert.deepEqual(onComment.mock.calls[0]?.[0], {
      type: "comment.created",
    });
    cloudSubscription.sendCursor(4, 5, null);
    assert.equal(sendCursor.mock.calls[0]?.[0], 4);
    unsubscribe();
    assert.equal(close.mock.calls.length, 0);
    cloudSubscription.close();
    assert.equal(close.mock.calls.length, 1);
  });
});

describe("board runtime comments and features", () => {
  it("forwards sendToAgent, threadId, reads, and version support", async () => {
    const {
      transport,
      createBoardComment,
      replyBoardComment,
      markBoardCommentRead,
      listBoardComments,
    } = makeTransport();
    const runtime = createShellBoardRuntime(transport, {
      threadId: "t1",
      commentThreadId: "c1",
    });
    assert.equal(runtime.features?.commentAgent, true);
    assert.equal(runtime.features?.versions, true);
    assert.equal(runtime.initialCommentId, "c1");
    const comments = runtime.comments!;
    await comments.createThread(
      "b1",
      1,
      2,
      "Hi",
      { objectId: "o1", offsetX: 3, offsetY: 4 },
      { sendToAgent: true },
    );
    assert.deepEqual(createBoardComment.mock.calls[0], [
      "b1",
      {
        x: 1,
        y: 2,
        body: "Hi",
        objectId: "o1",
        offsetX: 3,
        offsetY: 4,
        sendToAgent: true,
        threadId: "t1",
      },
    ]);
    await comments.addReply("b1", "c1", "Reply", { sendToAgent: true });
    assert.deepEqual(replyBoardComment.mock.calls[0], [
      "b1",
      "c1",
      { body: "Reply", sendToAgent: true, threadId: "t1" },
    ]);
    await comments.markThreadRead("b1", "c1");
    assert.deepEqual(markBoardCommentRead.mock.calls[0], ["b1", "c1"]);
    await comments.loadThreads("b1", true);
    assert.deepEqual(listBoardComments.mock.calls[0], ["b1", true]);
  });
});

describe("board runtime external feature flags", () => {
  it("supports external Studio comments and editable board titles", () => {
    const runtime = createShellBoardRuntime(makeTransport().transport, {
      externalComments: true,
      renameTitle: true,
    });
    assert.equal(runtime.features?.externalComments, true);
    assert.equal(runtime.features?.renameTitle, true);
  });
});
