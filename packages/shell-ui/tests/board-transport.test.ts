import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import type {
  IBoardCommentThread,
  IBoardSnapshot,
  IBoardSummary,
} from "@uikit/shell-api/contracts";
import { createBoardTransport } from "../src/shell/transport/boards";

const board: IBoardSummary = {
  id: "b1",
  workspaceId: "w1",
  title: "Launch",
  role: "owner",
  updatedAt: 10,
  createdAt: 5,
  commentCount: 0,
  openCommentCount: 0,
};

const snapshot: IBoardSnapshot = {
  doc: {
    version: 1,
    title: "Launch",
    objects: {},
    connectors: [],
    sizes: {},
    order: [],
  },
  positions: {},
};

const commentThread: IBoardCommentThread = {
  id: "c1",
  x: 10,
  y: 20,
  createdAt: 1,
  updatedAt: 1,
  createdBy: "u1",
  resolvedAt: null,
  objectId: null,
  offsetX: null,
  offsetY: null,
  messages: [],
};

const jsonResponse = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });

const commentResponse = (url: string, method: string) => {
  if (url.endsWith("/messages")) {
    return jsonResponse({ message: { id: "m1" }, thread: commentThread });
  }
  if (method === "POST" && url.endsWith("/comments")) {
    return jsonResponse({ thread: commentThread });
  }
  if (method === "PATCH") return jsonResponse(commentThread);
  return jsonResponse({ threads: [commentThread] });
};

const boardRoutes: Array<{
  match: (url: string, method: string) => boolean;
  value: unknown;
}> = [
  {
    match: (url, method) => url.endsWith("/snapshot") && method === "PUT",
    value: { rev: 2, updatedAt: 11 },
  },
  {
    match: url => url.endsWith("/snapshot"),
    value: { snapshot, rev: 1 },
  },
  {
    match: url => url.endsWith("/assets"),
    value: { id: "a1", url: "/asset/a1" },
  },
  {
    match: url => url.endsWith("/thumbnail"),
    value: { rev: 1 },
  },
  { match: url => url.endsWith("/links"), value: { links: [] } },
  { match: url => url.endsWith("/share"), value: { token: "tok" } },
  { match: url => url.endsWith("/versions"), value: { versions: [] } },
  { match: url => url.endsWith("/read"), value: { ok: true } },
  {
    match: url => url.endsWith("/boards/b1"),
    value: board,
  },
  {
    match: url => url.endsWith("/boards") || url.includes("/boards?"),
    value: { boards: [board] },
  },
];

const boardResponse = (url: string, method: string) => {
  const match = boardRoutes.find(route => route.match(url, method));
  return jsonResponse(match ? match.value : { ok: true });
};

const responseFor = (url: string, init?: RequestInit) => {
  const method = init?.method ?? "GET";
  if (url.includes("/comments")) return commentResponse(url, method);
  return boardResponse(url, method);
};

const stubFetch = () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return responseFor(url, init);
    }),
  );
  return calls;
};

class FakeSocket {
  static instances: FakeSocket[] = [];
  static OPEN = 1;
  readonly listeners = new Map<string, Array<(event: unknown) => void>>();
  readyState = 0;
  sent: string[] = [];
  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }
  addEventListener(type: string, listener: (event: unknown) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }
  emit(type: string, event: unknown) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
  open() {
    this.readyState = 1;
    this.emit("open", {});
  }
  send(value: string) {
    this.sent.push(value);
  }
  close() {
    this.readyState = 3;
    this.emit("close", {});
  }
  message(value: unknown) {
    this.emit("message", {
      data: typeof value === "string" ? value : JSON.stringify(value),
    });
  }
}

beforeEach(() => {
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("location", {
    protocol: "https:",
    host: "shell.test",
    origin: "https://shell.test",
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("board transport REST metadata", () => {
  it("calls board metadata and snapshot endpoints", async () => {
    const calls = stubFetch();
    const boardApi = createBoardTransport("");
    await boardApi.listWorkspaceBoards!("w1", { threadId: "t1" });
    await boardApi.listThreadBoards!("t1");
    await boardApi.getBoard!("b1");
    await boardApi.createBoard!("w1", { title: "Launch" });
    await boardApi.renameBoard!("b1", { title: "Launch v2" });
    await boardApi.archiveBoard!("b1");
    await boardApi.getBoardSnapshot!("b1");
    const saved = await boardApi.saveBoardSnapshot!("b1", snapshot, {
      baseRev: 1,
    });
    assert.equal(saved.rev, 2);
    assert.equal(calls.length, 8);
    assert.equal(calls[0]!.url, "/api/shell/workspaces/w1/boards?threadId=t1");
    assert.equal(calls[7]!.init?.method, "PUT");
    assert.equal(
      (calls[7]!.init!.headers as Record<string, string>)["if-match"],
      "1",
    );
  });

  it("calls board asset upload endpoints", async () => {
    const calls = stubFetch();
    const boardApi = createBoardTransport("");
    const image = await boardApi.uploadBoardImage!(
      "b1",
      new Blob(["x"], { type: "image/png" }),
    );
    await boardApi.uploadBoardThumbnail!(
      "b1",
      new Blob(["x"], { type: "image/webp" }),
    );
    assert.equal(image.url, "/asset/a1");
    assert.equal(calls.length, 2);
    assert.equal(calls[0]!.url, "/api/shell/boards/b1/assets");
    assert.equal(calls[1]!.url, "/api/shell/boards/b1/thumbnail");
  });
});

describe("board transport errors and comments", () => {
  it("throws errors for failed snapshot, image and comment requests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, _init?: RequestInit) => {
        if (url.endsWith("/comments")) {
          return jsonResponse({ error: "Comment denied" }, 403);
        }
        return jsonResponse({ error: "Nope" }, 400);
      }),
    );
    const boardApi = createBoardTransport("");
    await assert.rejects(boardApi.saveBoardSnapshot!("b1", snapshot), /Nope/);
    await assert.rejects(
      boardApi.uploadBoardImage!("b1", new Blob(["x"])),
      /Nope/,
    );
    await assert.rejects(
      boardApi.uploadBoardThumbnail!("b1", new Blob(["x"])),
      /thumbnail/,
    );
    await assert.rejects(boardApi.listBoardComments!("b1"), /Comment denied/);
  });

  it("calls board comment endpoints", async () => {
    const calls = stubFetch();
    const boardApi = createBoardTransport("");
    await boardApi.listBoardComments!("b1", true);
    await boardApi.createBoardComment!("b1", { x: 1, y: 2, body: "Hi" });
    await boardApi.replyBoardComment!("b1", "c1", { body: "Reply" });
    await boardApi.resolveBoardComment!("b1", "c1", true);
    await boardApi.deleteBoardComment!("b1", "c1");
    assert.equal(calls[0]!.url, "/api/shell/boards/b1/comments?resolved=1");
    assert.equal(calls[1]!.init?.method, "POST");
    assert.equal(calls[2]!.url, "/api/shell/boards/b1/comments/c1/messages");
    assert.equal(calls[3]!.init?.method, "PATCH");
    assert.equal(calls[4]!.init?.method, "DELETE");
  });
});

describe("board transport links and versions", () => {
  it("calls links, versions, restore, and read endpoints", async () => {
    const calls = stubFetch();
    const boardApi = createBoardTransport("");
    await boardApi.getBoardLinks!("b1");
    await boardApi.getBoardShare!("b1");
    await boardApi.setBoardShare!("b1", true);
    await boardApi.listBoardVersions!("b1");
    await boardApi.createBoardVersion!("b1");
    await boardApi.restoreBoardVersion!("b1", "v1");
    await boardApi.markBoardCommentRead!("b1", "c1");
    assert.equal(calls[0]!.url, "/api/shell/boards/b1/links");
    assert.equal(calls[1]!.url, "/api/shell/boards/b1/share");
    assert.equal(calls[2]!.init?.method, "POST");
    assert.equal(calls[3]!.url, "/api/shell/boards/b1/versions");
    assert.equal(calls[4]!.init?.method, "POST");
    assert.equal(calls[5]!.url, "/api/shell/boards/b1/versions/v1/restore");
    assert.equal(calls[6]!.url, "/api/shell/boards/b1/comments/c1/read");
  });
});

describe("board transport realtime frames", () => {
  it("parses snapshot, presence, cursor and event frames", () => {
    const handlers = {
      onSnapshot: vi.fn(),
      onPresence: vi.fn(),
      onCursor: vi.fn(),
      onEvent: vi.fn(),
    };
    const boardApi = createBoardTransport("");
    const subscription = boardApi.subscribeBoard!("b1", handlers);
    const socket = FakeSocket.instances[0]!;
    assert.match(
      socket.url,
      /^wss:\/\/shell\.test\/api\/shell\/boards\/b1\/ws$/,
    );
    socket.open();
    socket.message({ t: "welcome", rev: 1, snapshot });
    socket.message({ t: "snapshot", rev: 2, snapshot });
    socket.message({
      t: "presence",
      users: [{ clientId: "c2", name: "Teammate" }],
    });
    socket.message({
      t: "cursor",
      clientId: "c2",
      name: "Teammate",
      cursor: { x: 4, y: 8 },
    });
    socket.message({
      t: "event",
      event: { type: "comment.deleted", threadId: "c1" },
    });
    socket.message({ t: "pong" });
    socket.message("not json");
    assert.equal(handlers.onSnapshot.mock.calls.length, 2);
    assert.equal(handlers.onPresence.mock.calls.length, 1);
    assert.equal(handlers.onCursor.mock.calls.length, 1);
    assert.equal(handlers.onEvent.mock.calls.length, 1);
    subscription.sendCursor(3, 4);
    assert.equal(
      socket.sent.at(-1),
      JSON.stringify({ t: "presence", cursor: { x: 3, y: 4 }, editing: null }),
    );
    subscription.close();
  });
});

describe("board transport realtime reconnect", () => {
  it("reconnects after close and sends heartbeats with fake timers", () => {
    vi.useFakeTimers();
    const boardApi = createBoardTransport("");
    const subscription = boardApi.subscribeBoard!("b1", {
      onSnapshot: vi.fn(),
    });
    const first = FakeSocket.instances[0]!;
    first.open();
    vi.advanceTimersByTime(25_000);
    assert.equal(first.sent.at(-1), JSON.stringify({ t: "ping" }));
    first.close();
    vi.advanceTimersByTime(1000);
    assert.equal(FakeSocket.instances.length, 2);
    subscription.close();
    subscription.sendCursor(1, 2);
  });
});
