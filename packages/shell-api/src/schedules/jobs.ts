import type { ISchedule, IScheduledJobPayload } from "../contracts";
import { zScheduledJobPayload } from "../contracts";

export const SCHEDULE_JOB_FN = "shell.schedule";

export type IScheduleJobLike = {
  id: string;
  fn: string;
  time: number;
  payload: unknown;
  createdAt: number;
};

export const parseScheduledPayload = (
  payload: unknown,
): IScheduledJobPayload | null => {
  const parsed = zScheduledJobPayload.safeParse(payload);
  return parsed.success ? parsed.data : null;
};

export const isScheduleJob = (job: IScheduleJobLike) =>
  job.fn === SCHEDULE_JOB_FN && parseScheduledPayload(job.payload) !== null;

export const scheduleFromJob = (job: IScheduleJobLike): ISchedule | null => {
  const payload = parseScheduledPayload(job.payload);
  if (!payload) return null;
  return {
    id: job.id,
    title: payload.title,
    prompt: payload.prompt,
    timezone: payload.timezone,
    recurrence: payload.recurrence,
    createdBy: payload.createdBy,
    nextRunAt: job.time,
    createdAt: job.createdAt * 1000,
  };
};

export const jobsToSchedules = (jobs: readonly IScheduleJobLike[]) =>
  jobs
    .filter(isScheduleJob)
    .map(scheduleFromJob)
    .filter((schedule): schedule is ISchedule => schedule !== null)
    .toSorted((a, b) => a.nextRunAt - b.nextRunAt);
