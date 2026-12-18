import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  IThreadEvent,
  IThreadMessage,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import {
  createOptimisticMessage,
  isSystemNotice,
  nextMessageSeq,
  upsertMessage,
} from "../src/shell/engine/messages";
import { activeRuns, applyRunEvent } from "../src/shell/engine/runs";
import {
  applyWorkspaceEvent,
  lastThreadSeq,
  mergeThreadEvents,
  shouldApplyThreadEvent,
} from "../src/shell/engine/events";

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
  parts: [{ type: "text", text: id }],
  createdAt: seq,
  ...patch,
});

const foldEvents = (events: IThreadEvent[]): IThreadRun[] =>
  events.reduce<IThreadRun[]>(
    (runs, event) => applyRunEvent(runs, event, "t1"),
    [],
  );

const partEvents = (): IThreadEvent[] => [
  {
    seq: 2,
    type: "run.thought",
    runId: "r1",
    part: { type: "thought", text: "think", status: "streaming" },
  },
  {
    seq: 3,
    type: "run.progress",
    runId: "r1",
    part: { type: "progress", text: "50%", percent: 50 },
  },
  {
    seq: 4,
    type: "run.tool",
    runId: "r1",
    part: { type: "tool", callId: "c1", name: "search", status: "running" },
  },
  {
    seq: 5,
    type: "run.tool",
    runId: "r1",
    part: {
      type: "tool",
      callId: "c1",
      name: "search",
      status: "done",
      output: "ok",
    },
  },
  {
    seq: 8,
    type: "run.artifact",
    runId: "r1",
    part: { type: "artifact", id: "art1", kind: "file", title: "Plan" },
  },
];

const approvalEvents = (): IThreadEvent[] => [
  {
    seq: 6,
    type: "run.approval_requested",
    runId: "r1",
    part: {
      type: "approval_request",
      approvalId: "a1",
      title: "Approve",
      description: "Do it",
      status: "pending",
    },
  },
  {
    seq: 7,
    type: "run.approval_requested",
    runId: "r1",
    part: {
      type: "approval_request",
      approvalId: "a1",
      title: "Approve",
      description: "Do it",
      status: "approved",
    },
  },
];

const lifecycleEvents = (): IThreadEvent[] => {
  const events: IThreadEvent[] = [
    {
      seq: 1,
      type: "run.started",
      runId: "r1",
      requestId: "req",
      startedAt: 10,
    },
    ...partEvents(),
    ...approvalEvents(),
    { seq: 9, type: "run.completed", runId: "r1", finishedAt: 99 },
  ];
  return events.toSorted((a, b) => a.seq - b.seq);
};

const startedRun = (): IThreadRun[] =>
  foldEvents([{ seq: 1, type: "run.started", runId: "r2", startedAt: 5 }]);

describe("optimistic messages", () => {
  it("creates optimistic messages and dedupes by mutation id or id", () => {
    const optimistic = createOptimisticMessage({
      threadId: "t1",
      clientMutationId: "mut-1",
      parts: [{ type: "text", text: "Hello" }],
      authorId: "u1",
      authorName: "Ada",
      authorPicture: null,
      seq: 3,
      now: 100,
    });
    assert.equal(optimistic.id, "local:mut-1");
    const existing = [message("m1", 1), optimistic, message("m2", 2)];
    const server = message("m-confirmed", 3, { clientMutationId: "mut-1" });
    const reconciled = upsertMessage(existing, server);
    assert.deepEqual(
      reconciled.map(item => item.id),
      ["m1", "m2", "m-confirmed"],
    );
    assert.equal(upsertMessage(reconciled, { ...server }).length, 3);
    assert.equal(nextMessageSeq(reconciled), 4);
    assert.equal(nextMessageSeq([]), 1);
  });
});

describe("run folding merge", () => {
  it("folds run lifecycle events", () => {
    const runs = foldEvents(lifecycleEvents());
    assert.equal(runs.length, 1);
    const finalRun = runs[0]!;
    assert.equal(finalRun.status, "completed");
    assert.equal(finalRun.finishedAt, 99);
    assert.equal(finalRun.threadId, "t1");
    assert.equal(finalRun.parts.length, 5);
  });

  it("replaces repeated tool and approval parts", () => {
    const runs = foldEvents(lifecycleEvents());
    const tools = runs[0]!.parts.filter(part => part.type === "tool");
    assert.equal(tools.length, 1);
    assert.equal(tools[0]?.status, "done");
    const approvals = runs[0]!.parts.filter(
      part => part.type === "approval_request",
    );
    assert.equal(approvals.length, 1);
    assert.equal(approvals[0]?.status, "approved");
    assert.equal(activeRuns(runs).length, 0);
  });
});

describe("approval resolution folding", () => {
  it("applies approval resolution events", () => {
    const runs = foldEvents([
      {
        seq: 1,
        type: "run.started",
        runId: "r1",
        requestId: "req",
        startedAt: 10,
      },
      ...approvalEvents().slice(0, 1),
      {
        seq: 2,
        type: "run.approval_resolved",
        runId: "r1",
        part: {
          type: "approval_request",
          approvalId: "a1",
          title: "Approve",
          description: "Do it",
          status: "denied",
          decidedBy: "Alice",
          decidedAt: 20,
        },
      },
    ]);
    const part = runs[0]!.parts.find(item => item.type === "approval_request");
    assert.equal(part?.status, "denied");
    assert.equal(part?.decidedBy, "Alice");
  });
});

describe("run folding state", () => {
  it("handles running and error transitions", () => {
    const run = startedRun();
    assert.equal(run[0]?.status, "running");
    assert.equal(activeRuns(run).length, 1);
    const failed = applyRunEvent(run, {
      seq: 2,
      type: "run.error",
      runId: "r2",
      error: "boom",
      finishedAt: 8,
    });
    assert.equal(failed[0]?.status, "error");
    assert.equal(failed[0]?.error, "boom");
  });

  it("handles abort and ignores non-run events", () => {
    const run = startedRun();
    const aborted = applyRunEvent(run, {
      seq: 2,
      type: "run.aborted",
      runId: "r2",
      finishedAt: 8,
    });
    assert.equal(aborted[0]?.status, "aborted");
    assert.equal(
      applyRunEvent(run, { seq: 3, type: "presence.updated", presence: [] })[0]
        ?.status,
      "running",
    );
    assert.equal(
      applyRunEvent([], {
        seq: 4,
        type: "message.created",
        message: message("m", 4),
      }).length,
      0,
    );
    assert.equal(
      applyRunEvent(run, {
        seq: 5,
        type: "run.thought",
        runId: "missing",
        part: { type: "thought", text: "x", status: "done" },
      }).length,
      1,
    );
  });
});

describe("event cursor helpers", () => {
  it("dedupes and orders events by seq", () => {
    const a: IThreadEvent = {
      seq: 1,
      type: "message.created",
      message: message("m1", 1),
    };
    const b: IThreadEvent = {
      seq: 2,
      type: "run.started",
      runId: "r1",
      startedAt: 1,
    };
    const c: IThreadEvent = {
      seq: 3,
      type: "run.completed",
      runId: "r1",
      finishedAt: 2,
    };
    assert.deepEqual(
      mergeThreadEvents([c, a], [b, a]).map(event => event.seq),
      [1, 2, 3],
    );
    assert.equal(lastThreadSeq([a, c]), 3);
    assert.equal(lastThreadSeq([]), 0);
    assert.equal(shouldApplyThreadEvent(0, a), true);
    assert.equal(shouldApplyThreadEvent(1, a), false);
  });
});

describe("system notice detection", () => {
  it("separates subtle system notices from scheduled messages", () => {
    const notice = message("notice", 1, {
      authorKind: "system",
      authorId: null,
      authorName: "",
      parts: [
        {
          type: "system",
          text: "Alice joined this thread",
          event: "member.joined",
        },
      ],
    });
    const scheduled = message("scheduled", 1, {
      authorKind: "system",
      authorId: null,
      authorName: "Reminder",
      parts: [{ type: "text", text: "Do the thing" }],
    });
    assert.equal(isSystemNotice(notice), true);
    assert.equal(isSystemNotice(scheduled), false);
  });
});

describe("workspace event forwarding", () => {
  it("forwards workspace events to an updater", () => {
    let seen: unknown = null;
    applyWorkspaceEvent(
      event => {
        seen = event;
      },
      {
        type: "inbox.updated",
        row: {
          threadId: "t1",
          workspaceId: "w1",
          threadTitle: "T",
          readOnly: false,
          lastMessageAt: 1,
          lastSummary: "s",
          lastAuthorName: "A",
        },
      },
    );
    assert.ok(seen);
  });
});
