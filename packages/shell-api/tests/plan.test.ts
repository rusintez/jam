import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IThreadPlan } from "../src/contracts";
import {
  zProposePlanInput,
  zThreadEvent,
  zThreadPlan,
  zThreadSnapshot,
} from "../src/contracts";
import {
  approvalPolicyFor,
  mergeApprovalPartsIntoRuns,
  type IApprovalRecord,
} from "../src/thread/approvals";
import { parseProposePlanInput, settlePlanApproval } from "../src/thread/plan";
import { createPlanToolRegistrations } from "../src/thread/plan-tools";

const plan: IThreadPlan = {
  id: "plan-1",
  threadId: "t1",
  explanation: "Ship the feature",
  steps: [
    { id: "step-1", title: "Implement", status: "in_progress" },
    {
      id: "step-2",
      title: "Verify",
      detail: "Run checks",
      status: "pending",
    },
  ],
  status: "active",
  approvalId: "apr-1",
  createdBy: "u1",
  createdAt: 1,
  updatedAt: 2,
};

describe("plan contracts", () => {
  it("validates plan proposals, plans, snapshots and events", () => {
    assert.equal(
      zProposePlanInput.safeParse({
        explanation: "Do it",
        steps: [{ title: "Step one" }, { title: "Step two", detail: "More" }],
      }).success,
      true,
    );
    assert.equal(zProposePlanInput.safeParse({ steps: [] }).success, false);
    assert.deepEqual(parseProposePlanInput({ steps: [{ title: "One" }] }), {
      steps: [{ title: "One" }],
    });
    assert.equal(parseProposePlanInput({ steps: [] }), null);
    assert.equal(zThreadPlan.safeParse(plan).success, true);
    assert.equal(zThreadPlan.safeParse({ ...plan, steps: [] }).success, false);
    assert.equal(
      zThreadSnapshot.safeParse({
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
      }).success,
      true,
    );
    assert.equal(
      zThreadEvent.safeParse({
        seq: 2,
        type: "plan.updated",
        plan,
      }).success,
      true,
    );
  });
});

describe("plan approvals", () => {
  it("always gates plan proposals and ignores plan approval cards", () => {
    assert.equal(approvalPolicyFor("propose_plan")?.risk, "write");
    assert.equal(
      approvalPolicyFor("propose_plan", "all")?.title,
      "Approve plan",
    );
    assert.equal(approvalPolicyFor("update_plan_step", "all"), null);
    const record: IApprovalRecord = {
      approvalId: "apr-1",
      runId: "r1",
      taskId: "task-1",
      signalKey: "sig",
      toolName: "propose_plan",
      risk: "write",
      title: "Approve plan",
      description: "Plan",
      argsPreview: "{}",
      status: "pending",
      createdAt: 1,
      expiresAt: 2,
      decidedBy: null,
      decidedAt: null,
      reason: null,
    };
    const runs = [
      {
        id: "r1",
        threadId: "t1",
        status: "running" as const,
        startedAt: 1,
        parts: [],
      },
    ];
    const merged = mergeApprovalPartsIntoRuns(runs, [record]);
    assert.deepEqual(merged[0]?.parts, []);
  });
});

const fakePlanEnv = (calls: Array<{ sql: string; args: unknown[] }>) => {
  const rows = new Map<string, unknown>();
  rows.set("plan", { plan_json: JSON.stringify(plan) });
  const env = {
    DB: {
      prepare: (sql: string) => ({
        bind: (...args: unknown[]) => ({
          first: async () =>
            sql.includes("FROM thread_plans WHERE approval_id")
              ? rows.get("plan")
              : null,
          run: async () => {
            calls.push({ sql, args });
            if (sql.startsWith("INSERT INTO thread_plans")) {
              rows.set("plan", JSON.parse(String(args[4])));
            }
            return { success: true };
          },
        }),
      }),
    },
  } as never;
  return env;
};

describe("plan approval transitions", () => {
  it("maps approval decisions to plan status transitions", async () => {
    const calls: Array<{ sql: string; args: unknown[] }> = [];
    const env = fakePlanEnv(calls);
    const result = await settlePlanApproval(env, "apr-1", "denied");
    assert.equal(result?.plan.status, "rejected");
    assert.equal(calls[0]?.args[3], "rejected");
  });
});

describe("plan tool registrations", () => {
  it("exposes propose and update step tools", async () => {
    const tools = createPlanToolRegistrations({
      propose: async () => plan as never,
      updateStep: async () => ({
        plan: { ...plan, status: "active" as const },
        step: { ...plan.steps[0]!, status: "completed" as const },
      }),
    });
    assert.deepEqual(
      tools.map(tool => tool.name),
      ["propose_plan", "update_plan_step"],
    );
    const proposed = await tools[0]!.execute(
      { steps: [{ title: "Implement" }] },
      {} as never,
      {} as never,
    );
    assert.match(JSON.stringify(proposed), /step-1/);
    const updated = await tools[1]!.execute(
      { stepId: "step-1", status: "completed" },
      {} as never,
      {} as never,
    );
    assert.match(JSON.stringify(updated), /completed/);
  });
});
