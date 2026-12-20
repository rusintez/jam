import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import type {
  IMeResponse,
  IThreadMessage,
  IThreadSnapshot,
  IThreadSummary,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { authStatusOf, createHttpTransport } from "../src/shell/transport/http";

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
  account: { id: "a1", name: "Acme", plan: "team" },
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

const fixedResponses: Array<[string, unknown]> = [
  ["/auth/providers", { google: true, dev: true }],
  ["/push/config", { enabled: true, publicKey: "test-key" }],
  ["/push/subscribe", { ok: true, id: "p1" }],
  ["/push/unsubscribe", { ok: true }],
  ["/push/test", { configured: true, sent: 1, failed: 0 }],
  [
    "/files",
    {
      file: {
        type: "file",
        id: "f1",
        name: "a.txt",
        mime: "text/plain",
        size: 3,
      },
      messageId: "m1",
      seq: 1,
    },
  ],
  ["/auth/dev-login", { ok: true }],
  ["/auth/logout", { ok: true }],
  ["/me", me],
  ["/home", home],
  ["/snapshot", snapshot],
  ["/suggestions", { suggestions: ["Update the hero"] }],
  ["/threads", summary],
  [
    "/invites/tok",
    {
      status: "pending",
      kind: "email",
      email: "b@c.co",
      threadTitle: "Thread",
      workspaceName: "Acme",
      inviterName: "Ada",
    },
  ],
  [
    "/invites/tok/accept",
    { threadId: "t1", workspaceId: "w1", threadTitle: "Thread" },
  ],
  ["/threads/t1/members", { added: true, threadId: "t1", userId: "u2" }],
  ["/threads/t1/members/u2", { removed: true, threadId: "t1", userId: "u2" }],
  [
    "/members/invite",
    {
      id: "i1",
      threadId: "t1",
      kind: "link",
      email: null,
      status: "pending",
      expiresAt: 1,
      acceptUrl: "https://breezy.zsx.app/invite/tok",
    },
  ],
];

const installFetch = (calls: Array<{ url: string; init?: RequestInit }>) => {
  return vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const match = fixedResponses.find(([suffix]) => url.endsWith(suffix));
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

beforeEach(() => {
  wsInstances.length = 0;
  vi.stubGlobal("location", { protocol: "https:", host: "shell.test" });
  vi.stubGlobal("WebSocket", FakeSocket);
});
afterEach(() => vi.unstubAllGlobals());

describe("http transport requests", () => {
  it("calls auth, shell, sandbox, and invite endpoints with credentials", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.getAuthProviders();
    await transport.devSignIn?.();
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
      role: "member",
    });
    await transport.getInvitePreview("tok");
    await transport.acceptInvite("tok");
    await transport.createSandbox?.("w1", "New sandbox");
    await transport.linkSandboxToThread?.("t1", "sb1");
    await transport.cancelRun?.("t1", "r1");
    await transport.signOut();
    assert.equal(calls.length, 14);
    for (const call of calls) {
      assert.equal(call.init!.credentials, "include");
    }
    assert.equal(calls[0]!.url, "/api/auth/providers");
    assert.equal(calls[1]!.url, "/api/auth/dev-login");
    assert.equal(calls[5]!.url, "/api/shell/threads/t1/messages");
    assert.equal(calls[6]!.url, "/api/shell/threads");
    assert.equal(calls[8]!.url, "/api/invites/tok");
    assert.equal(calls[9]!.url, "/api/invites/tok/accept");
    assert.equal(calls[10]!.url, "/api/shell/workspaces/w1/sandboxes");
    assert.equal(calls[11]!.url, "/api/shell/threads/t1/sandboxes");
    assert.equal(calls[13]!.url, "/api/auth/logout");
  });
});

describe("http transport thread suggestions", () => {
  it("requests contextual suggestions for a thread", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    const result = await transport.getThreadSuggestions?.("t1");
    assert.deepEqual(result, { suggestions: ["Update the hero"] });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, "/api/shell/threads/t1/suggestions");
    assert.equal(calls[0]!.init!.credentials, "include");
  });
});

describe("http transport membership requests", () => {
  it("removes thread members with DELETE", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    const result = await transport.removeThreadMember?.("t1", "u2");
    assert.deepEqual(result, { removed: true, threadId: "t1", userId: "u2" });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, "/api/shell/threads/t1/members/u2");
    assert.equal(calls[0]!.init!.method, "DELETE");
    assert.equal(calls[0]!.init!.credentials, "include");
  });
});

describe("http transport push and file requests", () => {
  it("calls push and upload endpoints", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.getPushConfig?.();
    await transport.subscribePush?.({
      endpoint: "https://push.example/sub",
      keys: { p256dh: "p256dh", auth: "auth" },
    });
    await transport.unsubscribePush?.("https://push.example/sub");
    await transport.testPush?.("ws-1");
    await transport.uploadFile?.(
      "t1",
      new File(["abc"], "a.txt", { type: "text/plain" }),
    );
    await transport.openFileArtifact?.("file-1");
    assert.equal(calls.length, 6);
    assert.equal(calls[0]!.url, "/api/shell/push/config");
    assert.equal(calls[1]!.url, "/api/shell/push/subscribe");
    assert.equal(calls[2]!.url, "/api/shell/push/unsubscribe");
    assert.equal(calls[3]!.url, "/api/shell/push/test");
    assert.deepEqual(JSON.parse(String(calls[3]!.init!.body)), {
      workspaceId: "ws-1",
    });
    assert.equal(calls[4]!.url, "/api/shell/threads/t1/files");
    assert.equal(calls[4]!.init!.method, "POST");
    assert.equal(calls[5]!.url, "/api/shell/files/file-1/artifact");
    assert.equal(calls[5]!.init!.method, "POST");
  });

  it("loads speech-to-text configuration", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.getSpeechConfig?.();
    await transport.transcribeSpeech?.(
      new Blob(["abc"], { type: "audio/webm" }),
      "ru",
    );
    assert.equal(calls.length, 2);
    assert.equal(calls[0]!.url, "/api/shell/speech/config");
    assert.equal(calls[0]!.init!.credentials, "include");
    assert.equal(calls[1]!.url, "/api/shell/speech/transcribe");
    assert.equal(calls[1]!.init!.method, "POST");
    assert.equal(calls[1]!.init!.credentials, "include");
  });
});

describe("http transport workspace runtime requests", () => {
  it("calls workspace detail endpoints", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.getWorkspaceFiles?.("w1", "sb1");
    await transport.getWorkspaceRuntime?.("w1", "sb1");
    await transport.ensureWorkspaceDesktop?.("w1", "sb1", true);
    await transport.createWorkspaceDesktopSession?.("w1", "sb1");
    await transport.renameSandbox?.("w1", "sb1", "Renamed");
    await transport.deleteSandbox?.("w1", "sb1");
    await transport.getWorkspaceTeam?.("w1");
    assert.equal(calls.length, 7);
    assert.equal(calls[0]!.url, "/api/shell/workspaces/w1/sandboxes/sb1/files");
    assert.equal(
      calls[1]!.url,
      "/api/shell/workspaces/w1/sandboxes/sb1/runtime",
    );
    assert.equal(
      calls[2]!.url,
      "/api/shell/workspaces/w1/sandboxes/sb1/desktop",
    );
    assert.deepEqual(JSON.parse(String(calls[2]!.init!.body)), { retry: true });
    assert.equal(
      calls[3]!.url,
      "/api/shell/workspaces/w1/sandboxes/sb1/desktop/session",
    );
    assert.equal(calls[4]!.url, "/api/shell/workspaces/w1/sandboxes/sb1");
    assert.equal(calls[4]!.init!.method, "PATCH");
    assert.equal(calls[5]!.init!.method, "DELETE");
    assert.equal(calls[6]!.url, "/api/shell/workspaces/w1/team");
  });
});

describe("http transport shell tab requests", () => {
  it("lists, creates, and closes workspace shell tabs", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.listShellTabs?.("w1", "sb1");
    await transport.createShellTab?.("w1", "sb1");
    await transport.closeShellTab?.("w1", "sb1", "tab 1");
    assert.equal(calls.length, 3);
    assert.equal(
      calls[0]!.url,
      "/api/shell/workspaces/w1/sandboxes/sb1/shell/tabs",
    );
    assert.equal(calls[1]!.init!.method, "POST");
    assert.equal(
      calls[2]!.url,
      "/api/shell/workspaces/w1/sandboxes/sb1/shell/tabs/tab%201",
    );
    assert.equal(calls[2]!.init!.method, "DELETE");
  });
});

describe("http transport schedule requests", () => {
  it("lists and cancels workspace schedules", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.listWorkspaceSchedules?.("w1");
    await transport.cancelWorkspaceSchedule?.("w1", "sch1", "t1");
    assert.equal(calls.length, 2);
    assert.equal(calls[0]!.url, "/api/shell/workspaces/w1/schedules");
    assert.equal(
      calls[1]!.url,
      "/api/shell/workspaces/w1/schedules/sch1?threadId=t1",
    );
    assert.equal(calls[1]!.init!.method, "DELETE");
  });
});

describe("http transport thread schedule requests", () => {
  it("lists and cancels thread schedules", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.listThreadSchedules?.("t1");
    await transport.cancelThreadSchedule?.("t1", "sch1");
    assert.equal(calls.length, 2);
    assert.equal(calls[0]!.url, "/api/shell/threads/t1/schedules");
    assert.equal(calls[1]!.url, "/api/shell/threads/t1/schedules/sch1");
    assert.equal(calls[1]!.init!.method, "DELETE");
  });
});

describe("http transport skill requests", () => {
  it("lists, creates, updates, and deletes skills", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    const input = {
      name: "Skill",
      description: "Desc",
      instructions: "Do it",
    };
    await transport.listWorkspaceSkills?.("w1");
    await transport.createWorkspaceSkill?.("w1", input);
    await transport.updateWorkspaceSkill?.("w1", "sk1", input);
    await transport.archiveWorkspaceSkill?.("w1", "sk1");
    assert.equal(calls.length, 4);
    assert.equal(calls[0]!.url, "/api/shell/workspaces/w1/skills");
    assert.equal(calls[1]!.init!.method, "POST");
    assert.equal(calls[2]!.url, "/api/shell/workspaces/w1/skills/sk1");
    assert.equal(calls[2]!.init!.method, "PATCH");
    assert.equal(calls[3]!.init!.method, "POST");
  });
});

describe("http transport resource link requests", () => {
  it("links and unlinks thread resources", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.linkThreadResource?.("t1", "r1");
    await transport.unlinkThreadResource?.("t1", "r1");
    assert.equal(calls.length, 2);
    assert.equal(calls[0]!.url, "/api/shell/threads/t1/resources");
    assert.equal(calls[0]!.init!.method, "POST");
    assert.deepEqual(JSON.parse(String(calls[0]!.init!.body)), {
      resourceId: "r1",
    });
    assert.equal(calls[1]!.url, "/api/shell/threads/t1/resources/r1");
    assert.equal(calls[1]!.init!.method, "DELETE");
  });
});

describe("http transport artifact requests", () => {
  it("lists, reads, comments, renames, and deletes artifacts", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.listWorkspaceArtifacts?.("w1", { kind: "site" });
    await transport.listThreadArtifacts?.("t1");
    await transport.getArtifact?.("a1");
    await transport.createArtifactComment?.("a1", {
      body: "Hi",
      anchor: { x: 10, y: 20 },
      sendToAgent: true,
    });
    await transport.updateArtifactComment?.("a1", "c1", {
      status: "resolved",
    });
    await transport.renameArtifact?.("a1", { title: "New" });
    await transport.archiveArtifact?.("a1");
    assert.equal(calls.length, 7);
    assert.equal(calls[0]!.url, "/api/shell/workspaces/w1/artifacts?kind=site");
    assert.equal(calls[1]!.url, "/api/shell/threads/t1/artifacts");
    assert.equal(calls[2]!.url, "/api/shell/artifacts/a1");
    assert.equal(calls[3]!.init!.method, "POST");
    assert.deepEqual(JSON.parse(String(calls[3]!.init!.body)), {
      body: "Hi",
      anchor: { x: 10, y: 20 },
      sendToAgent: true,
    });
    assert.equal(calls[4]!.init!.method, "PATCH");
    assert.equal(calls[5]!.init!.method, "PATCH");
    assert.equal(calls[6]!.init!.method, "POST");
  });
});

describe("http transport style guide requests", () => {
  it("lists workspace project style guides", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.listProjectStyleGuides?.("w1");
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, "/api/shell/workspaces/w1/style-guides");
    assert.equal(calls[0]!.init!.credentials, "include");
  });

  it("gets, saves, and clears project style guides", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.getProjectStyleGuide?.("w1", "p1");
    await transport.setProjectStyleGuide?.("w1", "p1", {
      name: "DESIGN.md",
      content: "# Style",
    });
    await transport.deleteProjectStyleGuide?.("w1", "p1");
    assert.equal(calls.length, 3);
    assert.equal(
      calls[0]!.url,
      "/api/shell/workspaces/w1/projects/p1/style-guide",
    );
    assert.equal(calls[1]!.init!.method, "PUT");
    assert.equal(calls[2]!.init!.method, "DELETE");
  });
});

it("keeps setup assistance separate from persisted answers", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  installFetch(calls);
  const input = {
    mode: "followup" as const,
    profile: { goal: "Weekly reports" },
  };
  await createHttpTransport().assistSetup?.("team id", input);
  assert.equal(
    calls[0]?.url,
    "/api/shell/workspaces/team%20id/onboarding/assist",
  );
  assert.equal(calls[0]?.init?.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[0]?.init?.body)), input);
});

describe("http transport onboarding and workspace style guide requests", () => {
  it("reads and saves setup records and guide inheritance", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.getOnboarding?.("w1");
    await transport.saveOnboarding?.("w1", {
      revision: 0,
      step: "interview",
      status: "in_progress",
      draft: { profile: { goal: "Planning" } },
    });
    await transport.getWorkspaceStyleGuide?.("w1");
    await transport.buildWorkspaceStyleGuideFromUrl?.("w1", {
      url: "https://acme.example",
    });
    await transport.setWorkspaceStyleGuide?.("w1", {
      content: "# Guide",
      revision: 1,
    });
    await transport.deleteWorkspaceStyleGuide?.("w1");
    await transport.getThreadStyleGuide?.("t1");
    assert.equal(calls.length, 7);
    assert.equal(calls[0]!.url, "/api/shell/workspaces/w1/onboarding");
    assert.equal(calls[1]!.init!.method, "PATCH");
    assert.deepEqual(JSON.parse(String(calls[1]!.init!.body)), {
      revision: 0,
      step: "interview",
      status: "in_progress",
      draft: { profile: { goal: "Planning" } },
    });
    assert.equal(calls[2]!.url, "/api/shell/workspaces/w1/style-guide");
    assert.equal(
      calls[3]!.url,
      "/api/shell/workspaces/w1/style-guide/from-url",
    );
    assert.equal(calls[3]!.init!.method, "POST");
    assert.deepEqual(JSON.parse(String(calls[3]!.init!.body)), {
      url: "https://acme.example",
    });
    assert.equal(calls[4]!.init!.method, "PUT");
    assert.equal(calls[5]!.init!.method, "DELETE");
    assert.equal(calls[6]!.url, "/api/shell/threads/t1/style-guide");
  });
});

describe("http transport workspace setup preferences", () => {
  it("reads and saves workspace setup preferences", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.getWorkspaceSetup?.("w1");
    await transport.saveWorkspaceSetup?.("w1", {
      revision: 1,
      hidden: false,
      collapsed: true,
      skip: "invite",
    });
    assert.equal(calls.length, 2);
    assert.equal(calls[0]!.url, "/api/shell/workspaces/w1/setup");
    assert.equal(calls[1]!.url, "/api/shell/workspaces/w1/setup");
    assert.equal(calls[1]!.init!.method, "PATCH");
    assert.deepEqual(JSON.parse(String(calls[1]!.init!.body)), {
      revision: 1,
      hidden: false,
      collapsed: true,
      skip: "invite",
    });
  });
});

describe("http transport site requests", () => {
  it("lists, creates, updates, and deletes sites", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.listWorkspaceSites?.("w1");
    await transport.createSite?.("w1", { port: 3000, slug: "demo" });
    await transport.updateSite?.("s1", { title: "Demo 2" });
    await transport.archiveSite?.("s1");
    assert.equal(calls.length, 4);
    assert.equal(calls[0]!.url, "/api/shell/workspaces/w1/sites");
    assert.equal(calls[1]!.init!.method, "POST");
    assert.equal(calls[2]!.init!.method, "PATCH");
    assert.equal(calls[3]!.init!.method, "POST");
  });
});

describe("http transport thread member requests", () => {
  it("adds existing workspace members to a thread", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    const result = await transport.addThreadMember?.("t1", "u2");
    assert.equal(result?.added, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, "/api/shell/threads/t1/members");
    assert.equal(calls[0]!.init!.method, "POST");
  });
});

describe("http transport MCP token requests", () => {
  it("calls MCP token endpoints", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    installFetch(calls);
    const transport = createHttpTransport();
    await transport.listMcpTokens?.();
    await transport.createMcpToken?.({ name: "MCP client" });
    await transport.revokeMcpToken?.("mcp1");
    assert.equal(calls.length, 3);
    assert.equal(calls[0]!.url, "/api/shell/mcp-tokens");
    assert.equal(calls[1]!.init!.method, "POST");
    assert.equal(calls[2]!.url, "/api/shell/mcp-tokens/mcp1");
    assert.equal(calls[2]!.init!.method, "DELETE");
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
    const error = await transport.getMe().catch((caught: unknown) => caught);
    assert.ok(error instanceof Error);
    assert.match(error.message, /Forbidden/);
    assert.equal(authStatusOf(error), 403);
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
