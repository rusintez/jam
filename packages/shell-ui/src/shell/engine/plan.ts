import type { IThreadPlan } from "@uikit/shell-api/contracts";

export type IPlanProgress = {
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
};

export const planProgress = (
  plan: Pick<IThreadPlan, "steps">,
): IPlanProgress => {
  let completed = 0;
  let inProgress = 0;
  let pending = 0;
  for (const step of plan.steps) {
    if (step.status === "completed") completed += 1;
    else if (step.status === "in_progress") inProgress += 1;
    else pending += 1;
  }
  return { total: plan.steps.length, completed, inProgress, pending };
};

export const planTriggerTitle = (plan: IThreadPlan): string => {
  const progress = planProgress(plan);
  if (plan.status === "active") {
    return `Plan · ${progress.completed}/${progress.total} completed`;
  }
  if (plan.status === "completed") {
    return `Plan completed · ${progress.total} steps`;
  }
  if (plan.status === "rejected") return "Plan rejected";
  if (plan.status === "cancelled") return "Plan cancelled";
  return "Proposed plan";
};
