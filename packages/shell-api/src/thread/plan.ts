import type {
  IPlanStep,
  IPlanStatus,
  IProposePlanInput,
  IThreadPlan,
} from "../contracts";
import { zProposePlanInput, zThreadPlan } from "../contracts";
import type { Env } from "../env";

type IPlanRow = {
  plan_json: string;
};

const planOfRow = (row: IPlanRow | null): IThreadPlan | null => {
  if (!row) return null;
  try {
    const parsed = zThreadPlan.safeParse(JSON.parse(row.plan_json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

export const parseProposePlanInput = (
  args: unknown,
): IProposePlanInput | null => {
  const parsed = zProposePlanInput.safeParse(args);
  return parsed.success ? parsed.data : null;
};

export const getThreadPlan = async (
  env: Env,
  threadId: string,
): Promise<IThreadPlan | null> => {
  const row = await env.DB.prepare(
    "SELECT plan_json FROM thread_plans WHERE thread_id = ?",
  )
    .bind(threadId)
    .first<IPlanRow>();
  return planOfRow(row);
};

export const getThreadPlanByApproval = async (
  env: Env,
  approvalId: string,
): Promise<IThreadPlan | null> => {
  const row = await env.DB.prepare(
    "SELECT plan_json FROM thread_plans WHERE approval_id = ?",
  )
    .bind(approvalId)
    .first<IPlanRow>();
  return planOfRow(row);
};

export const saveThreadPlan = async (
  env: Env,
  plan: IThreadPlan,
): Promise<IThreadPlan> => {
  await env.DB.prepare(
    `INSERT INTO thread_plans
      (thread_id, id, approval_id, status, plan_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(thread_id) DO UPDATE SET
       id = excluded.id,
       approval_id = excluded.approval_id,
       status = excluded.status,
       plan_json = excluded.plan_json,
       updated_at = excluded.updated_at`,
  )
    .bind(
      plan.threadId,
      plan.id,
      plan.approvalId ?? null,
      plan.status,
      JSON.stringify(plan),
      plan.updatedAt,
    )
    .run();
  return plan;
};

const stepsOf = (input: IProposePlanInput): IPlanStep[] =>
  input.steps.map((step, index) => ({
    id: `step-${index + 1}`,
    title: step.title,
    status: "pending",
    ...(step.detail ? { detail: step.detail } : {}),
  }));

export const createProposedPlan = async (
  env: Env,
  input: {
    threadId: string;
    approvalId: string;
    plan: IProposePlanInput;
    createdBy?: string | null;
  },
): Promise<IThreadPlan> => {
  const now = Date.now();
  const plan: IThreadPlan = {
    id: `plan-${crypto.randomUUID()}`,
    threadId: input.threadId,
    steps: stepsOf(input.plan),
    status: "proposed",
    approvalId: input.approvalId,
    createdBy: input.createdBy ?? null,
    createdAt: now,
    updatedAt: now,
    ...(input.plan.explanation ? { explanation: input.plan.explanation } : {}),
  };
  return saveThreadPlan(env, plan);
};

export const activatePlan = async (
  env: Env,
  input: {
    threadId: string;
    plan?: IProposePlanInput | null;
    createdBy?: string | null;
  },
): Promise<{ plan: IThreadPlan; changed: boolean }> => {
  const existing = await getThreadPlan(env, input.threadId);
  if (existing) {
    if (existing.status === "active") return { plan: existing, changed: false };
    const next = {
      ...existing,
      status: "active" as const,
      updatedAt: Date.now(),
    };
    return { plan: await saveThreadPlan(env, next), changed: true };
  }
  if (!input.plan) throw new Error("No plan proposal is available");
  const now = Date.now();
  const plan: IThreadPlan = {
    id: `plan-${crypto.randomUUID()}`,
    threadId: input.threadId,
    steps: stepsOf(input.plan),
    status: "active",
    createdBy: input.createdBy ?? null,
    createdAt: now,
    updatedAt: now,
    ...(input.plan.explanation ? { explanation: input.plan.explanation } : {}),
  };
  return { plan: await saveThreadPlan(env, plan), changed: true };
};

export const updatePlanStep = async (
  env: Env,
  input: {
    threadId: string;
    stepId: string;
    status: IPlanStep["status"];
  },
): Promise<{ plan: IThreadPlan; step: IPlanStep }> => {
  const plan = await getThreadPlan(env, input.threadId);
  if (!plan) throw new Error("This thread has no active plan");
  if (plan.status !== "active") {
    throw new Error(`Plan is ${plan.status}, not active`);
  }
  const step = plan.steps.find(item => item.id === input.stepId);
  if (!step) throw new Error(`Unknown plan step "${input.stepId}"`);
  const steps = plan.steps.map(item =>
    item.id === input.stepId ? { ...item, status: input.status } : item,
  );
  const completed = steps.every(item => item.status === "completed");
  const next: IThreadPlan = {
    ...plan,
    steps,
    status: completed ? "completed" : "active",
    updatedAt: Date.now(),
  };
  const saved = await saveThreadPlan(env, next);
  return {
    plan: saved,
    step: saved.steps.find(item => item.id === input.stepId) ?? step,
  };
};

const planStatusAfterApproval = (
  status: "approved" | "denied" | "expired" | "cancelled",
): IPlanStatus => {
  if (status === "approved") return "active";
  if (status === "denied") return "rejected";
  return "cancelled";
};

export const settlePlanApproval = async (
  env: Env,
  approvalId: string,
  status: "approved" | "denied" | "expired" | "cancelled",
): Promise<{ plan: IThreadPlan; changed: boolean } | null> => {
  const plan = await getThreadPlanByApproval(env, approvalId);
  if (!plan) return null;
  const nextStatus = planStatusAfterApproval(status);
  if (plan.status === nextStatus) return { plan, changed: false };
  const next: IThreadPlan = {
    ...plan,
    status: nextStatus,
    updatedAt: Date.now(),
  };
  return { plan: await saveThreadPlan(env, next), changed: true };
};
