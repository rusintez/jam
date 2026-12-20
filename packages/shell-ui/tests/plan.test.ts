import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IThreadPlan, IThreadSnapshot } from "@uikit/shell-api/contracts";
import {
  PLAN_OPEN_STORAGE_PREFIX,
  planOpenStorageKey,
  planProgress,
  planTriggerTitle,
  readPlanExpanded,
  writePlanExpanded,
  type IPlanStorage,
} from "../src/shell/engine/plan";
import { applyThreadEventToSnapshot } from "../src/shell/engine/snapshot";

const plan: IThreadPlan = {
  id: "plan-1",
  threadId: "t1",
  explanation: "Ship the feature",
  steps: [
    { id: "step-1", title: "Implement", status: "completed" },
    { id: "step-2", title: "Verify", status: "in_progress" },
    { id: "step-3", title: "Share", status: "pending" },
  ],
  status: "active",
  approvalId: "apr-1",
  createdAt: 1,
  updatedAt: 2,
};

describe("plan helpers", () => {
  it("computes step progress and trigger titles", () => {
    assert.deepEqual(planProgress(plan), {
      total: 3,
      completed: 1,
      inProgress: 1,
      pending: 1,
    });
    assert.equal(planTriggerTitle(plan), "Plan · 1/3 completed");
    assert.equal(
      planTriggerTitle({ ...plan, status: "completed" }),
      "Plan completed · 3 steps",
    );
    assert.equal(
      planTriggerTitle({ ...plan, status: "rejected" }),
      "Plan rejected",
    );
    assert.equal(
      planTriggerTitle({ ...plan, status: "cancelled" }),
      "Plan cancelled",
    );
    assert.equal(
      planTriggerTitle({ ...plan, status: "proposed" }),
      "Proposed plan",
    );
  });
});

describe("plan expansion preference", () => {
  it("defaults to collapsed and persists per thread/plan", () => {
    const values = new Map<string, string>();
    const storage: IPlanStorage = {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
    };
    assert.equal(readPlanExpanded(storage, "t1", "plan-1"), false);
    writePlanExpanded(storage, "t1", "plan-1", true);
    assert.equal(readPlanExpanded(storage, "t1", "plan-1"), true);
    assert.equal(readPlanExpanded(storage, "t1", "plan-2"), false);
    assert.equal(readPlanExpanded(storage, "t2", "plan-1"), false);
    assert.equal(values.get(planOpenStorageKey("t1", "plan-1")), "1");
    assert.ok(
      planOpenStorageKey("t1", "plan-1").startsWith(PLAN_OPEN_STORAGE_PREFIX),
    );
    writePlanExpanded(storage, "t1", "plan-1", false);
    assert.equal(readPlanExpanded(storage, "t1", "plan-1"), false);
  });

  it("tolerates unavailable storage", () => {
    assert.equal(readPlanExpanded(null, "t1", "plan-1"), false);
    const failing: IPlanStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    assert.equal(readPlanExpanded(failing, "t1", "plan-1"), false);
    assert.doesNotThrow(() => writePlanExpanded(failing, "t1", "plan-1", true));
  });
});

describe("plan snapshot events", () => {
  it("applies plan.updated events to the snapshot", () => {
    const snapshot = {
      thread: {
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
      },
      seq: 1,
      messages: [],
      runs: [],
      resourceLinks: [],
      presence: [],
    } satisfies IThreadSnapshot;
    const next = applyThreadEventToSnapshot(snapshot, {
      seq: 2,
      type: "plan.updated",
      plan,
    });
    assert.equal(next.seq, 2);
    assert.deepEqual(next.plan, plan);
    assert.equal(
      applyThreadEventToSnapshot(next, {
        seq: 2,
        type: "plan.updated",
        plan: { ...plan, status: "completed" },
      }).plan?.status,
      "active",
    );
  });
});
