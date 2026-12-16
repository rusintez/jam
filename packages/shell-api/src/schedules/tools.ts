import { z } from "zod";
import type { IScheduleInput, ISchedule } from "../contracts";
import { zScheduleRecurrence } from "../contracts";

type IScheduleToolDeps = {
  create: (input: IScheduleInput) => Promise<ISchedule>;
  list: () => ISchedule[];
  cancel: (id: string) => Promise<"cancelled" | "not_found" | "forbidden">;
};

const schemaOf = (shape: z.ZodRawShape) =>
  z.toJSONSchema(z.object(shape), { io: "input" }) as object;

const errorResult = (prefix: string, error: unknown) => ({
  isError: true,
  output: [
    {
      type: "text" as const,
      text: `${prefix}: ${error instanceof Error ? error.message : "unknown error"}`,
    },
  ],
});

const createScheduleTool = (deps: IScheduleToolDeps) => ({
  name: "schedule_create",
  description:
    "Schedule a reminder or prompt for this thread. At fire time it is injected into the thread (steering the current run if one is active, or starting a run if idle). recurrence.type: once uses at (epoch milliseconds), daily/weekdays/weekly use time HH:MM in the given IANA timezone, interval uses everySeconds (>=60). timezone is an IANA name and defaults to UTC. Omit title for a sensible default. See the current UTC time in the context above.",
  parameters: schemaOf({
    title: z.string().trim().min(1).max(120).optional(),
    prompt: z.string().trim().min(1).max(4000),
    timezone: z.string().trim().min(1).default("UTC"),
    recurrence: zScheduleRecurrence,
  }),
  replay: "unsafe" as const,
  execute: async (args: Record<string, unknown>) => {
    try {
      const input = z
        .object({
          title: z.string().trim().min(1).max(120).optional(),
          prompt: z.string().trim().min(1).max(4000),
          timezone: z.string().trim().min(1).default("UTC"),
          recurrence: zScheduleRecurrence,
        })
        .parse(args) as IScheduleInput;
      const schedule = await deps.create(input);
      return {
        output: [
          {
            type: "text" as const,
            text: `Scheduled "${schedule.title}" (${schedule.id}), next run at ${new Date(schedule.nextRunAt).toISOString()} in ${schedule.timezone}.`,
          },
        ],
      };
    } catch (error) {
      return errorResult("Could not create schedule", error);
    }
  },
});

const listScheduleTool = (deps: IScheduleToolDeps) => ({
  name: "schedule_list",
  description:
    "List active schedules targeting this thread, with ids, prompts, recurrence, timezone, and next run time.",
  parameters: z.toJSONSchema(z.object({}), { io: "input" }) as object,
  replay: "safe" as const,
  execute: async () => {
    const schedules = deps.list();
    return {
      output: [
        {
          type: "text" as const,
          text:
            JSON.stringify(
              schedules.map(schedule => ({
                id: schedule.id,
                title: schedule.title,
                prompt: schedule.prompt,
                timezone: schedule.timezone,
                recurrence: schedule.recurrence,
                nextRunAt: new Date(schedule.nextRunAt).toISOString(),
              })),
              null,
              2,
            ) || "[]",
        },
      ],
    };
  },
});

const cancelScheduleTool = (deps: IScheduleToolDeps) => ({
  name: "schedule_cancel",
  description: "Cancel an active schedule targeting this thread by id.",
  parameters: schemaOf({ id: z.string().trim().min(1) }),
  replay: "unsafe" as const,
  execute: async (args: Record<string, unknown>) => {
    try {
      const id = z.string().trim().min(1).parse(args.id);
      const result = await deps.cancel(id);
      if (result === "cancelled") {
        return {
          output: [
            { type: "text" as const, text: `Cancelled schedule ${id}.` },
          ],
        };
      }
      return {
        isError: true,
        output: [
          {
            type: "text" as const,
            text:
              result === "forbidden"
                ? `You can only cancel schedules you created (or ask the workspace principal).`
                : `Schedule ${id} was not found.`,
          },
        ],
      };
    } catch (error) {
      return errorResult("Could not cancel schedule", error);
    }
  },
});

export const createScheduleToolRegistrations = (deps: IScheduleToolDeps) => [
  createScheduleTool(deps),
  listScheduleTool(deps),
  cancelScheduleTool(deps),
];
