import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  IThreadEvent,
  IThreadMessage,
  IThreadSnapshot,
  IThreadSummary,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import {
  applyWorkspaceEventToHome,
  updateThreadInHome,
} from "../src/shell/engine/home";
import {
  addOptimisticToSnapshot,
  applyThreadEventToSnapshot,
  removeMessageFromSnapshot,
} from "../src/shell/engine/snapshot";

const thread = (patch: Partial<IThreadSummary> = {}): IThreadSummary => ({
  id: "t1",
  workspaceId: "w1",
  projectId: null,
  kind: "thread",
  title: "Launch",
  readOnly: false,
  createdBy: "u1",
  lastMessageAt: 10,
  lastSummary: "hello",
  lastAuthorName: "Ada",
  collaborators: [],
  createdAt: 1,
  ...patch,
});

const message = (
  id: string,
  seq: number,
  patch: Partial<IThreadMessage> = {},
): IThreadMessage => ({
  id,
  threadId: "t1",
  seq,
  authorKind: "user",
  authorId: "u1",
  authorName: "Ada",
  parts: [{ type: "text", text: "hi" }],
  createdAt: seq,
  ...patch,
});

const home = (patch: Partial<IWorkspaceHome> = {}): IWorkspaceHome => ({
  workspace: { id: "w1", accountId: "a1", name: "General", slug: "general" },
  role: "principal",
  cosThreadId: "t-cos",
  projects: [],
  threads: [thread()],
  inbox: [],
  sandboxes: [],
  ...patch,
});

const snapshot = (patch: Partial<IThreadSnapshot> = {}): IThreadSnapshot => ({
  thread: thread(),
  messages: [message("m1", 1)],
  runs: [],
  resourceLinks: [],
  presence: [],
  seq: 1,
  ...patch,
});

describe("home thread updates", () => {
  it("ignores other workspaces and CoS threads", () => {
    const base = home();
    assert.equal(updateThreadInHome(base, thread({ workspaceId: "w2" })), base);
    assert.equal(
      updateThreadInHome(base, thread({ kind: "cos", id: "t-cos" })),
      base,
    );
  });

  it("updates existing threads and inbox rows", () => {
    const base = home();
    const updated = updateThreadInHome(
      base,
      thread({
        title: "Renamed",
        lastSummary: "new summary",
        lastAuthorName: "Bo",
      }),
    );
    assert.equal(updated.threads[0]?.title, "Renamed");
    assert.equal(updated.inbox[0]?.lastSummary, "new summary");
    assert.equal(updated.inbox[0]?.lastAuthorName, "Bo");
  });
});

describe("home new thread updates", () => {
  it("appends new threads and handles missing message metadata", () => {
    const base = home({ threads: [], inbox: [] });
    const fresh = updateThreadInHome(
      base,
      thread({
        id: "t2",
        lastMessageAt: null,
        lastSummary: null,
        lastAuthorName: null,
      }),
    );
    assert.equal(fresh.threads[0]?.id, "t2");
    assert.equal(fresh.inbox.length, 0);
    const withTime = updateThreadInHome(
      base,
      thread({
        id: "t3",
        lastMessageAt: 5,
        lastSummary: null,
        lastAuthorName: null,
      }),
    );
    assert.equal(withTime.inbox[0]?.lastAuthorName, "Unknown");
    assert.match(withTime.inbox[0]?.lastSummary ?? "", /Launch/);
  });
});

describe("home workspace events", () => {
  it("applies inbox and thread events", () => {
    const base = home({ inbox: [] });
    const row = {
      threadId: "t1",
      workspaceId: "w1",
      threadTitle: "Launch",
      readOnly: false,
      lastMessageAt: 20,
      lastSummary: "inbox",
      lastAuthorName: "Astra",
    };
    const inboxed = applyWorkspaceEventToHome(base, {
      type: "inbox.updated",
      row,
    });
    assert.equal(inboxed.inbox[0]?.lastSummary, "inbox");
    const ignored = applyWorkspaceEventToHome(base, {
      type: "inbox.updated",
      row: { ...row, workspaceId: "w2" },
    });
    assert.equal(ignored, base);
    const threaded = applyWorkspaceEventToHome(base, {
      type: "thread.updated",
      thread: thread({ title: "Via event" }),
    });
    assert.equal(threaded.threads[0]?.title, "Via event");
    const presence = applyWorkspaceEventToHome(base, {
      type: "presence.updated",
      presence: [],
    });
    assert.equal(presence, base);
  });
});

describe("deleted thread events", () => {
  it("removes deleted threads and their inbox rows", () => {
    const base = home({
      inbox: [
        {
          threadId: "t1",
          workspaceId: "w1",
          threadTitle: "Launch",
          readOnly: false,
          lastMessageAt: 20,
          lastSummary: "inbox",
          lastAuthorName: "Astra",
        },
        {
          threadId: "t2",
          workspaceId: "w1",
          threadTitle: "Keep",
          readOnly: false,
          lastMessageAt: 21,
          lastSummary: "keep",
          lastAuthorName: "Astra",
        },
      ],
    });
    const after = applyWorkspaceEventToHome(base, {
      type: "thread.deleted",
      threadId: "t1",
    });
    assert.deepEqual(after.threads, []);
    assert.deepEqual(
      after.inbox.map(row => row.threadId),
      ["t2"],
    );
  });
});

describe("snapshot message events", () => {
  it("replaces snapshot, ignores stale, and checks thread", () => {
    const base = snapshot();
    const next = snapshot({ seq: 5 });
    assert.equal(
      applyThreadEventToSnapshot(base, {
        seq: 9,
        type: "snapshot",
        snapshot: next,
      }),
      next,
    );
    assert.equal(
      applyThreadEventToSnapshot(base, {
        seq: 1,
        type: "message.created",
        message: message("m2", 1),
      }),
      base,
    );
    assert.equal(
      applyThreadEventToSnapshot(base, {
        seq: 2,
        type: "message.created",
        message: message("m2", 2, { threadId: "other" }),
      }),
      base,
    );
  });
});

describe("snapshot message upserts", () => {
  it("upserts agent and user messages", () => {
    const base = snapshot();
    const agent = applyThreadEventToSnapshot(base, {
      seq: 2,
      type: "message.created",
      message: message("m2", 2, {
        authorKind: "agent",
        authorName: "Astra",
        parts: [{ type: "markdown", markdown: "**done**" }],
      }),
    });
    assert.equal(agent.messages.length, 2);
    assert.equal(agent.thread.lastAuthorName, "Astra");
    assert.equal(agent.thread.lastSummary, "**done**");
    const user = applyThreadEventToSnapshot(agent, {
      seq: 3,
      type: "message.created",
      message: message("m3", 3, { authorName: "Bo" }),
    });
    assert.equal(user.thread.lastAuthorName, "Astra");
    assert.equal(user.seq, 3);
  });
});

describe("snapshot other events", () => {
  it("applies thread updates and presence", () => {
    const base = snapshot();
    const updated = applyThreadEventToSnapshot(base, {
      seq: 2,
      type: "thread.updated",
      thread: thread({ title: "New" }),
    });
    assert.equal(updated.thread.title, "New");
    const other = applyThreadEventToSnapshot(base, {
      seq: 2,
      type: "thread.updated",
      thread: thread({ id: "other" }),
    });
    assert.equal(other, base);
    const presence = applyThreadEventToSnapshot(base, {
      seq: 2,
      type: "presence.updated",
      presence: [{ userId: "u1", name: "Ada", color: "#f00" }],
    });
    assert.equal(presence.presence.length, 1);
  });

  it("applies thread resource link updates", () => {
    const linked = applyThreadEventToSnapshot(snapshot(), {
      seq: 2,
      type: "thread.resources.updated",
      resourceLinks: [
        {
          threadId: "t1",
          resourceId: "r1",
          kind: "connector",
          name: "CRM",
          access: { inspect: true, use: true, write: false },
          addedBy: "u1",
        },
      ],
    });
    assert.equal(linked.resourceLinks[0]?.resourceId, "r1");
  });
});

describe("snapshot run events", () => {
  it("folds run events into runs", () => {
    const base = snapshot();
    const event: IThreadEvent = {
      seq: 2,
      type: "run.started",
      runId: "r1",
      startedAt: 5,
    };
    const next = applyThreadEventToSnapshot(base, event);
    assert.equal(next.runs.length, 1);
    assert.equal(next.runs[0]?.threadId, "t1");
    assert.equal(base.runs.length, 0);
  });
});

describe("snapshot optimistic helpers", () => {
  it("adds and removes optimistic messages", () => {
    const base = snapshot();
    const optimistic = message("local:mut", 2, {
      clientMutationId: "mut",
      createdAt: 99,
    });
    const added = addOptimisticToSnapshot(base, optimistic);
    assert.equal(added.messages.length, 2);
    const removed = removeMessageFromSnapshot(added, "local:mut");
    assert.equal(removed.messages.length, 1);
  });
});
