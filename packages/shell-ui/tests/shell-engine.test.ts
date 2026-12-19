import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  IInboxRow,
  IProject,
  IThreadSummary,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import {
  resolveAccount,
  shouldResetAccount,
} from "../src/shell/engine/accounts";
import {
  sortInbox,
  summaryLine,
  upsertInboxRow,
} from "../src/shell/engine/inbox";
import {
  avatarOverflow,
  groupThreads,
  threadSidebarStatus,
  threadsForRole,
} from "../src/shell/engine/threads";

const workspace = (
  id: string,
  role: IWorkspaceSummary["role"],
): IWorkspaceSummary => ({
  id,
  accountId: "a1",
  name: id,
  slug: id,
  role,
});

const thread = (
  id: string,
  patch: Partial<IThreadSummary> = {},
): IThreadSummary => ({
  id,
  workspaceId: "w1",
  projectId: null,
  kind: "thread",
  title: id,
  readOnly: false,
  createdBy: "u1",
  lastMessageAt: null,
  lastSummary: null,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
  ...patch,
});

const project = (id: string): IProject => ({
  id,
  workspaceId: "w1",
  name: id,
  glyph: "folder",
  color: "gray",
  createdAt: 1,
});

const inbox = (threadId: string, lastMessageAt: number): IInboxRow => ({
  threadId,
  workspaceId: "w1",
  threadTitle: threadId,
  readOnly: false,
  lastMessageAt,
  lastSummary: `summary ${threadId}`,
  lastAuthorName: "Ada",
});

const home = (patch: Partial<IWorkspaceHome> = {}): IWorkspaceHome => ({
  workspace: { id: "w1", accountId: "a1", name: "W", slug: "w" },
  role: "principal",
  cosThreadId: null,
  projects: [],
  threads: [],
  inbox: [],
  inboxReadThrough: {},
  sandboxes: [],
  ...patch,
});

describe("workspace selection", () => {
  it("prefers requested workspace, then principal workspace, then first", () => {
    const workspaces = [
      workspace("shared", "member"),
      workspace("own", "principal"),
    ];
    assert.equal(resolveAccount(workspaces, "shared")?.id, "shared");
    assert.equal(resolveAccount(workspaces, "missing")?.id, "own");
    assert.equal(
      resolveAccount([workspace("shared", "member")], null)?.id,
      "shared",
    );
    assert.equal(resolveAccount([], "own"), null);
  });

  it("detects workspace switches", () => {
    assert.equal(shouldResetAccount("a", "b"), true);
    assert.equal(shouldResetAccount("a", "a"), false);
    assert.equal(shouldResetAccount(null, null), false);
  });
});

describe("inbox selectors", () => {
  it("builds single-line summaries and truncates", () => {
    assert.equal(summaryLine("\n  Hello   world\nsecond"), "Hello world");
    assert.equal(summaryLine("abcdefghij", 5), "abcd…");
    assert.equal(summaryLine("hello", 5), "hello");
    assert.equal(summaryLine("\n\n", 5), "");
  });

  it("sorts newest first and upserts rows idempotently", () => {
    const rows = [inbox("b", 100), inbox("a", 100), inbox("c", 200)];
    assert.deepEqual(
      sortInbox(rows).map(row => row.threadId),
      ["c", "a", "b"],
    );
    const updated = upsertInboxRow(rows, {
      ...inbox("b", 300),
      lastSummary: "new",
    });
    assert.deepEqual(
      updated.map(row => row.threadId),
      ["b", "c", "a"],
    );
    assert.equal(updated[0]?.lastSummary, "new");
    assert.equal(updated.length, 3);
  });
});

describe("thread selectors", () => {
  it("groups threads by project and separates unfiled threads", () => {
    const projects = [project("p1"), project("p2")];
    const buckets = groupThreads(projects, [
      thread("a", { projectId: "p1" }),
      thread("b", { projectId: "p2" }),
      thread("c", { projectId: "missing" }),
      thread("d"),
      thread("e", { projectId: "p1" }),
    ]);
    assert.deepEqual(
      buckets.projects.map(group => [
        group.project.id,
        group.threads.map(t => t.id),
      ]),
      [
        ["p1", ["a", "e"]],
        ["p2", ["b"]],
      ],
    );
    assert.deepEqual(
      buckets.unfiled.map(t => t.id),
      ["c", "d"],
    );
  });
});

describe("thread sidebar status", () => {
  it("prioritizes approval, then working, then unread agent replies", () => {
    const baseHome = home({
      inboxReadThrough: { t1: 50 },
    });
    assert.equal(
      threadSidebarStatus(baseHome, thread("t1", { agentStatus: "approval" })),
      "approval",
    );
    assert.equal(
      threadSidebarStatus(baseHome, thread("t1", { agentStatus: "working" })),
      "working",
    );
    assert.equal(
      threadSidebarStatus(
        baseHome,
        thread("t1", {
          lastMessageAt: 100,
          lastAuthorName: "Breezy",
        }),
      ),
      "unread",
    );
    assert.equal(
      threadSidebarStatus(baseHome, thread("t1", { lastMessageAt: 100 })),
      null,
    );
  });

  it("clears unread once the agent reply is read", () => {
    assert.equal(
      threadSidebarStatus(
        home({ inboxReadThrough: { t1: 100 } }),
        thread("t1", {
          lastMessageAt: 100,
          lastAuthorName: "Breezy",
        }),
      ),
      null,
    );
  });
});

describe("thread selectors without unfiled threads", () => {
  it("keeps all projects even when there are no unfiled threads", () => {
    const projects = [project("p1"), project("p2")];
    const buckets = groupThreads(projects, [thread("a", { projectId: "p1" })]);
    assert.equal(buckets.projects.length, 2);
    assert.deepEqual(buckets.unfiled, []);
  });

  it("excludes CoS from the normal thread list", () => {
    assert.deepEqual(
      threadsForRole([thread("a"), thread("cos", { kind: "cos" })], true).map(
        item => item.id,
      ),
      ["a"],
    );
  });

  it("computes avatar overflow", () => {
    const collaborators = Array.from({ length: 5 }, (_, index) => ({
      userId: `u${index}`,
      name: `User ${index}`,
    }));
    assert.deepEqual(avatarOverflow(collaborators, 3), {
      visible: collaborators.slice(0, 3),
      overflow: 2,
    });
    assert.equal(avatarOverflow(collaborators, 8).overflow, 0);
    assert.equal(avatarOverflow([], 3).visible.length, 0);
  });
});
