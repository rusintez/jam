import { z } from "zod";
import { zTimestamp } from "./tenancy";

export const zPlanStepStatus = z.enum(["pending", "in_progress", "completed"]);
export type IPlanStepStatus = z.infer<typeof zPlanStepStatus>;

export const zPlanStep = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  detail: z.string().optional(),
  status: zPlanStepStatus.default("pending"),
});
export type IPlanStep = z.infer<typeof zPlanStep>;

export const zPlanStatus = z.enum([
  "proposed",
  "active",
  "completed",
  "rejected",
  "cancelled",
]);
export type IPlanStatus = z.infer<typeof zPlanStatus>;

export const zThreadPlan = z.object({
  id: z.string().min(1),
  threadId: z.string().min(1),
  explanation: z.string().optional(),
  steps: z.array(zPlanStep).min(1),
  status: zPlanStatus,
  approvalId: z.string().min(1).optional(),
  createdBy: z.string().nullable().optional(),
  createdAt: zTimestamp,
  updatedAt: zTimestamp,
});
export type IThreadPlan = z.infer<typeof zThreadPlan>;

export const zProposePlanInput = z.object({
  explanation: z.string().trim().max(600).optional(),
  steps: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160),
        detail: z.string().trim().max(600).optional(),
      }),
    )
    .min(1)
    .max(20),
});
export type IProposePlanInput = z.infer<typeof zProposePlanInput>;

export const zUpdatePlanStepInput = z.object({
  stepId: z.string().trim().min(1),
  status: zPlanStepStatus,
});
export type IUpdatePlanStepInput = z.infer<typeof zUpdatePlanStepInput>;
