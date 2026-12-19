import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  IInboxRow,
  IProject,
  IThreadSummary,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import {
  resolveWorkspace,
  shouldResetWorkspace,
  workspaceRoleLabel,
} from "../src/shell/engine/workspaces";
import {
  sortInbox,
  summaryLine,
  upsertInboxRow,
} from "../src/shell/engine/inbox";
import {
  avatarOverflow,
  groupThreads,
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

describe("workspace selection", () => {
  it("prefers requested workspace, then principal workspace, then first", () => {
    const workspaces = [
      workspace("shared", "member"),
      workspace("own", "principal"),
    ];
    assert.equal(resolveWorkspace(workspaces, "shared")?.id, "shared");
    assert.equal(resolveWorkspace(workspaces, "missing")?.id, "own");
    assert.equal(
      resolveWorkspace([workspace("shared", "member")], null)?.id,
      "shared",
    );
    assert.equal(resolveWorkspace([], "own"), null);
    assert.equal(
      workspaceRoleLabel(workspace("own", "principal")),
      "Principal",
    );
    assert.equal(workspaceRoleLabel(workspace("shared", "member")), "Member");
  });

  it("detects workspace switches", () => {
    assert.equal(shouldResetWorkspace("a", "b"), true);
    assert.equal(shouldResetWorkspace("a", "a"), false);
    assert.equal(shouldResetWorkspace(null, null), false);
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
