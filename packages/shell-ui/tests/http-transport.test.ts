import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import type {
  IMeResponse,
  IThreadMessage,
  IThreadSnapshot,
  IThreadSummary,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { createHttpTransport } from "../src/shell/transport/http";

const wsInstances: FakeSocket[] = [];

class FakeSocket {
  readonly listeners = new Map<string, Array<(event: unknown) => void>>();
  closed = false;
  constructor(readonly url: string) {
    wsInstances.push(this);
  }
  addEventListener(type: string, listener: (event: unknown) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }
  close() {
    this.closed = true;
  }
  emit(type: string, event: unknown) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

const summary: IThreadSummary = {
  id: "t1",
  workspaceId: "w1",
  projectId: null,
  kind: "thread",
  title: "Thread",
  readOnly: false,
  createdBy: "u1",
  lastMessageAt: null,
  lastSummary: null,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
};

const message: IThreadMessage = {
  id: "m1",
  threadId: "t1",
  seq: 1,
  authorKind: "agent",
  authorId: "a1",
  authorName: "Astra",
  parts: [{ type: "text", text: "Hello" }],
  createdAt: 10,
};

const me: IMeResponse = {
  user: { id: "u1", email: "a@b.co", name: "Ada" },
  account: { id: "a1", name: "Acme", plan: "team", seatLimit: 5 },
  isPrincipal: true,
  workspaces: [],
  capabilities: {
    principal: true,
    cos: true,
    library: true,
    manageWorkspace: true,
    createThread: true,
    inviteToThread: true,
    linkResources: true,
  },
};

const home: IWorkspaceHome = {
  workspace: { id: "w1", accountId: "a1", name: "Acme", slug: "acme" },
  role: "principal",
  cosThreadId: null,
  projects: [],
  threads: [],
  inbox: [],
  sandboxes: [],
};

const snapshot: IThreadSnapshot = {
  thread: summary,
  seq: 2,
  messages: [],
  runs: [],
  resourceLinks: [],
  presence: [],
};

const jsonResponse = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });

const setupWeb = () => {
  wsInstances.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal("location", { protocol: "http:", host: "shell.test" });
  vi.stubGlobal("WebSocket", FakeSocket);
};

const installFetch = (calls: Array<{ url: string; init?: RequestInit }>) => {
  const fixed: Array<[string, unknown]> = [
    ["/dev/session", { ok: true }],
    ["/me", me],
    ["/home", home],
    ["/snapshot", snapshot],
    ["/threads", summary],
    [
      "/members/invite",
      {
        id: "i1",
        threadId: "t1",
        email: "b@c.co",
        status: "pending",
        expiresAt: 1,
      },
    ],
  ];
  return vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const match = fixed.find(([suffix]) => url.endsWith(suffix));
      if (match) return jsonResponse(match[1]);
      if (url.endsWith("/messages")) {
        return jsonResponse({ clientMutationId: "m", messageId: "m1", seq: 1 });
      }
      if (url.endsWith("/sandboxes")) {
        const body = url.includes("/workspaces/")
          ? { id: "sb1", name: "New sandbox", isDefault: false, status: "cold" }
          : { ok: true };
        return jsonResponse(body);
      }
      return jsonResponse({ ok: true });
    }),
  );
};

describe("http transport requests", () => {
  beforeEach(() => {
    wsInstances.length = 0;
    vi.stubGlobal("location", { protocol: "https:", host: "shell.test" });
    vi.stubGlobal("WebSocket", FakeSocket);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("calls endpoints with credentials and JSON bodies", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.setMode("member");
    await transport.getMe();
    await transport.listWorkspace("w1");
    await transport.getThreadSnapshot("t1");
    await transport.sendMessage("t1", {
      clientMutationId: "m",
      parts: [{ type: "text", text: "hi" }],
    });
    await transport.createThread?.({ workspaceId: "w1", title: "New" });
    await transport.inviteToThread?.({
      threadId: "t1",
      email: "b@c.co",
      role: "member",
    });
    await transport.createSandbox?.("w1", "New sandbox");
    await transport.linkSandboxToThread?.("t1", "sb1");
    await transport.cancelRun?.("t1", "r1");
    assert.equal(calls.length, 10);
    for (const call of calls) {
      assert.equal(call.init!.credentials, "include");
    }
    const sessionBody = JSON.parse(String(calls[0]!.init!.body)) as {
      email: string;
    };
    assert.equal(sessionBody.email, "jordan@acme.test");
    assert.equal(calls[4]!.url, "/api/shell/threads/t1/messages");
    assert.equal(calls[5]!.url, "/api/shell/threads");
    assert.equal(calls[7]!.url, "/api/shell/workspaces/w1/sandboxes");
    assert.equal(calls[8]!.url, "/api/shell/threads/t1/sandboxes");
  });
});

describe("http transport errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("throws API error messages", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "Forbidden" }, 403)),
    );
    const transport = createHttpTransport();
    await assert.rejects(() => transport.getMe(), /Forbidden/);
  });
});

describe("workspace subscriptions", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("parses events and reconnects", () => {
    setupWeb();
    const transport = createHttpTransport();
    const events: unknown[] = [];
    const off = transport.subscribeWorkspace("w1", event => {
      events.push(event);
    });
    const first = wsInstances[0]!;
    assert.match(
      first.url,
      /^ws:\/\/shell\.test\/api\/shell\/workspaces\/w1\/ws/,
    );
    first.emit("message", {
      data: JSON.stringify({ type: "presence.updated", presence: [] }),
    });
    first.emit("message", { data: "not json" });
    first.emit("message", { data: JSON.stringify({ type: "nope" }) });
    assert.equal(events.length, 1);
    first.emit("close", {});
    vi.advanceTimersByTime(900);
    assert.equal(wsInstances.length, 2);
    off();
    assert.equal(wsInstances[1]!.closed, true);
  });
});

describe("thread subscriptions", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("replays events after the latest sequence", () => {
    setupWeb();
    const transport = createHttpTransport();
    const events: number[] = [];
    const off = transport.subscribeThread("t1", 4, event => {
      events.push(event.seq);
    });
    const socket = wsInstances[0]!;
    assert.match(socket.url, /after=4$/);
    socket.emit("message", {
      data: JSON.stringify({ seq: 5, type: "message.created", message }),
    });
    socket.emit("message", { data: JSON.stringify({ seq: 6, type: "bad" }) });
    assert.deepEqual(events, [5]);
    socket.emit("close", {});
    vi.advanceTimersByTime(900);
    assert.match(wsInstances[1]!.url, /after=5$/);
    off();
  });
});
