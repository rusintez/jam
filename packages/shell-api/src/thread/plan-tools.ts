import { z } from "zod";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import type { IPlanStep, IThreadPlan } from "../contracts";
import { zProposePlanInput, zUpdatePlanStepInput } from "../contracts";

export type IPlanToolDeps = {
  propose: (args: unknown) => Promise<IThreadPlan>;
  updateStep: (
    args: unknown,
  ) => Promise<{ plan: IThreadPlan; step: IPlanStep }>;
};

const errorResult = (prefix: string, error: unknown) => ({
  isError: true,
  output: [
    {
      type: "text" as const,
      text: `${prefix}: ${error instanceof Error ? error.message : "unknown error"}`,
    },
  ],
});

const proposePlanTool = (deps: IPlanToolDeps): ToolRegistration => ({
  name: "propose_plan",
  description:
    "Propose a multi-step execution plan for the user to approve before doing non-trivial work. Provide a short explanation and 1-20 concrete steps. The principal must approve the plan before it becomes active. Use for multi-step planning, builds, research, migrations, or when the user asks for a plan; skip for simple single-step questions.",
  parameters: z.toJSONSchema(zProposePlanInput, { io: "input" }) as object,
  replay: "unsafe",
  execute: async (args: Record<string, unknown>) => {
    try {
      const plan = await deps.propose(args);
      const lines = plan.steps.map(
        step => `${step.id}: ${step.title} (${step.status})`,
      );
      return {
        output: [
          {
            type: "text" as const,
            text: `Plan ${plan.id} is ${plan.status} with ${plan.steps.length} steps:\n${lines.join("\n")}\nUpdate progress with update_plan_step using the step ids.`,
          },
        ],
      };
    } catch (error) {
      return errorResult("Could not activate plan", error);
    }
  },
});

const updatePlanStepTool = (deps: IPlanToolDeps): ToolRegistration => ({
  name: "update_plan_step",
  description:
    "Update one step of the active thread plan as you start or finish it. stepId comes from propose_plan (step-1, step-2, ...). Mark a step in_progress when starting and completed when done; completing every step completes the plan.",
  parameters: z.toJSONSchema(zUpdatePlanStepInput, { io: "input" }) as object,
  replay: "unsafe",
  execute: async (args: Record<string, unknown>) => {
    try {
      const { plan, step } = await deps.updateStep(args);
      return {
        output: [
          {
            type: "text" as const,
            text: `Step ${step.id} ("${step.title}") is now ${step.status}. Plan status: ${plan.status}.`,
          },
        ],
      };
    } catch (error) {
      return errorResult("Could not update plan step", error);
    }
  },
});

export const createPlanToolRegistrations = (
  deps: IPlanToolDeps,
): ToolRegistration[] => [proposePlanTool(deps), updatePlanStepTool(deps)];
