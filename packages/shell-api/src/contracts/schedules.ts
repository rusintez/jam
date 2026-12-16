import { z } from "zod";

export const zScheduleWeekday = z.enum([
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
]);
export type IScheduleWeekday = z.infer<typeof zScheduleWeekday>;

export const zScheduleClockTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

export const zScheduleRecurrence = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("once"),
    at: z.number().int().positive(),
  }),
  z.object({
    type: z.literal("daily"),
    time: zScheduleClockTime,
  }),
  z.object({
    type: z.literal("weekdays"),
    time: zScheduleClockTime,
  }),
  z.object({
    type: z.literal("weekly"),
    days: z.array(zScheduleWeekday).min(1).max(7),
    time: zScheduleClockTime,
  }),
  z.object({
    type: z.literal("interval"),
    everySeconds: z.number().int().min(60),
  }),
]);
export type IScheduleRecurrence = z.infer<typeof zScheduleRecurrence>;

export const zScheduleInput = z.object({
  title: z.string().trim().max(120).optional(),
  prompt: z.string().trim().min(1).max(4000),
  timezone: z.string().trim().min(1).max(80),
  recurrence: zScheduleRecurrence,
});
export type IScheduleInput = z.infer<typeof zScheduleInput>;

export const zScheduleCreateInput = zScheduleInput.extend({
  threadId: z.string().min(1),
});
export type IScheduleCreateInput = z.infer<typeof zScheduleCreateInput>;

export const zSchedule = z.object({
  id: z.string().min(1),
  title: z.string(),
  prompt: z.string(),
  timezone: z.string().min(1),
  recurrence: zScheduleRecurrence,
  createdBy: z.string().min(1),
  nextRunAt: z.number().int().positive(),
  createdAt: z.number().int().nonnegative(),
});
export type ISchedule = z.infer<typeof zSchedule>;

export const zScheduledJobPayload = z.object({
  kind: z.literal("shell.schedule"),
  title: z.string(),
  prompt: z.string(),
  timezone: z.string().min(1),
  recurrence: zScheduleRecurrence,
  createdBy: z.string().min(1),
});
export type IScheduledJobPayload = z.infer<typeof zScheduledJobPayload>;

export const zWorkspaceSchedule = zSchedule.extend({
  threadId: z.string().min(1),
  threadTitle: z.string(),
  threadKind: z.string().min(1),
});
export type IWorkspaceSchedule = z.infer<typeof zWorkspaceSchedule>;

export const zScheduleList = z.object({
  schedules: z.array(zSchedule),
});
export type IScheduleList = z.infer<typeof zScheduleList>;

export const zWorkspaceSchedules = z.object({
  schedules: z.array(zWorkspaceSchedule),
});
export type IWorkspaceSchedules = z.infer<typeof zWorkspaceSchedules>;
