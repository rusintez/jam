import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, it, vi } from "vitest";
import type { Env } from "../src/env";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    ctx: unknown;
    env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));

import { BoardDO } from "../src/boards/BoardDO";

type IBind = string | number | null;

const normalizeRow = (raw: unknown) => {
  if (!raw || typeof raw !== "object") return raw;
  const row: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    row[key] = typeof value === "bigint" ? Number(value) : value;
  }
  return row;
};

class FakeSql {
  private readonly db = new DatabaseSync(":memory:");

  exec<T>(query: string, ...params: IBind[]) {
    if (query.trim().toUpperCase().startsWith("SELECT")) {
      const rows = this.db
        .prepare(query)
        .all(...params)
        .map(normalizeRow);
      return { toArray: () => rows as T[] };
    }
    if (params.length > 0) this.db.prepare(query).run(...params);
    else this.db.exec(query);
    return { toArray: () => [] as T[] };
  }
}

class FakeSocket {
  readonly sent: string[] = [];
  attachment: unknown = null;

  send(payload: string) {
    this.sent.push(payload);
  }

  serializeAttachment(value: unknown) {
    this.attachment = value;
  }

  deserializeAttachment() {
    return this.attachment;
  }

  close() {
    this.attachment = null;
  }
}

class FakePair {
  [0]: FakeSocket;
  [1]: FakeSocket;

  constructor() {
    this[0] = new FakeSocket();
    this[1] = new FakeSocket();
  }
}

const RealResponse = globalThis.Response;

class FakeResponse {
  status!: number;
  headers!: Headers;
  webSocket?: unknown;

  constructor(
    body?: BodyInit | null,
    init?: ResponseInit & { webSocket?: unknown },
  ) {
    if (init?.status === 101) {
      this.status = 101;
      this.headers = new Headers();
      this.webSocket = init.webSocket;
      return;
    }
    return new RealResponse(body, init) as unknown as FakeResponse;
  }
}

const responseCtor = Object.assign(
  function ResponseStub(body?: BodyInit | null, init?: ResponseInit) {
    return new FakeResponse(body, init);
  },
  {
    json: RealResponse.json.bind(RealResponse),
    redirect: RealResponse.redirect.bind(RealResponse),
  },
);

const createDo = () => {
  const sql = new FakeSql();
  const sockets: FakeSocket[] = [];
  const state = {
    storage: { sql },
    blockConcurrencyWhile: (fn: () => Promise<void>) => fn(),
    acceptWebSocket: (socket: FakeSocket) => sockets.push(socket),
    getWebSockets: () => sockets,
  };
  const board = new BoardDO(state as never, {} as Env);
  return { board, sockets };
};

const framesOf = (socket: FakeSocket) =>
  socket.sent.map(raw => JSON.parse(raw) as Record<string, unknown>);

const putRequest = (title: string, headers: Record<string, string> = {}) =>
  new Request("https://board.internal/snapshot", {
    method: "PUT",
    headers,
    body: JSON.stringify(snapshot(title)),
  });

const snapshot = (title: string) => ({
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

beforeAll(() => {
  vi.stubGlobal("WebSocketPair", FakePair);
  vi.stubGlobal("Response", responseCtor);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("BoardDO snapshot validation", () => {
  it("rejects empty, viewer, and invalid snapshot writes", async () => {
    const { board } = createDo();
    const initial = await board.fetch(
      new Request("https://board.internal/snapshot"),
    );
    assert.equal(initial.status, 404);
    const forbidden = await board.fetch(
      putRequest("Nope", { "x-shell-role": "viewer" }),
    );
    assert.equal(forbidden.status, 403);
    const invalid = await board.fetch(
      new Request("https://board.internal/snapshot", {
        method: "PUT",
        body: JSON.stringify({ doc: {} }),
      }),
    );
    assert.equal(invalid.status, 400);
  });
});

describe("BoardDO snapshot revisions", () => {
  it("saves, conflicts, and loads snapshots", async () => {
    const { board } = createDo();
    const saved = await board.fetch(putRequest("First", { "if-match": "0" }));
    const savedBody = (await saved.json()) as { rev: number };
    assert.equal(saved.status, 200);
    assert.equal(savedBody.rev, 1);
    const conflict = await board.fetch(
      putRequest("Stale", { "if-match": "0" }),
    );
    assert.equal(conflict.status, 409);
    const badTag = await board.fetch(
      putRequest("Stale", { "if-match": "oops" }),
    );
    assert.equal(badTag.status, 409);
    const loaded = await board.fetch(
      new Request("https://board.internal/snapshot"),
    );
    const loadedBody = (await loaded.json()) as {
      snapshot: { doc: { title: string } };
    };
    assert.equal(loadedBody.snapshot.doc.title, "First");
  });
});

describe("BoardDO routing errors", () => {
  it("rejects unsupported methods and paths", async () => {
    const { board } = createDo();
    const wrongPath = await board.fetch(
      new Request("https://board.internal/unknown"),
    );
    assert.equal(wrongPath.status, 404);
    const wrongMethod = await board.fetch(
      new Request("https://board.internal/snapshot", { method: "DELETE" }),
    );
    assert.equal(wrongMethod.status, 405);
  });
});

describe("BoardDO versions", () => {
  it("stores, lists, and restores versions", async () => {
    const { board } = createDo();
    await board.fetch(
      putRequest("First", {
        "x-shell-user-id": "u1",
        "x-shell-user-name": "Alex",
        "x-shell-user-email": "alex@example.com",
      }),
    );
    await board.fetch(putRequest("Second"));
    const listed = await board.fetch(
      new Request("https://board.internal/versions"),
    );
    const listBody = (await listed.json()) as {
      versions: Array<{ id: string; author: { email: string } | null }>;
    };
    assert.equal(listBody.versions.length, 2);
    assert.equal(listBody.versions.at(-1)?.author?.email, "alex@example.com");
    const restored = await board.fetch(
      new Request(
        `https://board.internal/versions/${listBody.versions.at(-1)!.id}/restore`,
        { method: "POST" },
      ),
    );
    assert.equal(restored.status, 200);
    const loaded = await board.fetch(
      new Request("https://board.internal/snapshot"),
    );
    const loadedBody = (await loaded.json()) as {
      snapshot: { doc: { title: string } };
      rev: number;
    };
    assert.equal(loadedBody.snapshot.doc.title, "First");
    assert.equal(loadedBody.rev, 3);
    const manual = await board.fetch(
      new Request("https://board.internal/versions", { method: "POST" }),
    );
    assert.equal(manual.status, 201);
    const missing = await board.fetch(
      new Request("https://board.internal/versions/missing/restore", {
        method: "POST",
      }),
    );
    assert.equal(missing.status, 404);
  });
});

describe("BoardDO events", () => {
  it("validates and broadcasts events to open sockets", async () => {
    const { board, sockets } = createDo();
    const invalid = await board.fetch(
      new Request("https://board.internal/event", {
        method: "POST",
        body: JSON.stringify({ type: "bad" }),
      }),
    );
    assert.equal(invalid.status, 400);
    await board.fetch(
      new Request("https://board.internal/ws", {
        headers: {
          "x-shell-user-id": "u1",
          "x-shell-user-name": "Alex",
          "x-shell-user-picture": "pic.png",
        },
      }),
    );
    const valid = await board.fetch(
      new Request("https://board.internal/event", {
        method: "POST",
        body: JSON.stringify({ type: "board.renamed", title: "Renamed" }),
      }),
    );
    assert.equal(valid.status, 200);
    const eventFrame = framesOf(sockets[0]!).find(frame => frame.t === "event");
    assert.equal(eventFrame !== undefined, true);
  });
});

describe("BoardDO sockets", () => {
  it("handles presence, cursor, ping, and close cleanup", async () => {
    const { board, sockets } = createDo();
    const open = async (userId: string, name: string) => {
      const response = await board.fetch(
        new Request("https://board.internal/ws", {
          headers: {
            "x-shell-user-id": userId,
            "x-shell-user-name": name,
          },
        }),
      );
      assert.equal(response.status, 101);
      return response.webSocket as unknown as FakeSocket;
    };
    await open("u1", "Alex");
    await open("u2", "");
    assert.equal(sockets.length, 2);
    const first = sockets[0]!;
    const second = sockets[1]!;
    assert.equal(framesOf(first)[0]?.t, "welcome");
    assert.match(JSON.stringify(framesOf(first)), /"userId":"u2"/);
    await board.webSocketMessage(
      first as never,
      JSON.stringify({ t: "presence", cursor: { x: 4, y: 5 }, editing: "o1" }),
    );
    assert.equal(
      framesOf(second).some(frame => frame.t === "cursor"),
      true,
    );
    await board.webSocketMessage(first as never, "not-json");
    await board.webSocketMessage(
      first as never,
      JSON.stringify({ t: "presence" }),
    );
    await board.webSocketMessage(first as never, JSON.stringify({ t: "ping" }));
    assert.equal(framesOf(first).at(-1)?.t, "pong");
    await board.webSocketMessage(first as never, new ArrayBuffer(2));
    await board.webSocketClose(first as never);
    await board.webSocketError(first as never);
    const lastPresence = framesOf(second)
      .filter(frame => frame.t === "presence")
      .at(-1) as { users?: Array<{ userId?: string }> } | undefined;
    assert.equal(
      lastPresence?.users?.some(user => user.userId === "u1"),
      false,
    );
  });
});
