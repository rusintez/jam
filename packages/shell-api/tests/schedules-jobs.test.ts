import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  isScheduleJob,
  jobsToSchedules,
  parseScheduledPayload,
  scheduleFromJob,
} from "../src/schedules/jobs";

const payload = {
  kind: "shell.schedule",
  title: "Reminder",
  prompt: "Ping me",
  timezone: "UTC",
  recurrence: { type: "once", at: 5000 },
  createdBy: "u1",
};

describe("schedule job helpers", () => {
  it("parses and maps schedule jobs", () => {
    assert.deepEqual(parseScheduledPayload(payload), payload);
    assert.equal(parseScheduledPayload({ nope: true }), null);
    const job = {
      id: "sch1",
      fn: "shell.schedule",
      time: 5000,
      payload,
      createdAt: 10,
    };
    assert.equal(isScheduleJob(job), true);
    assert.equal(isScheduleJob({ ...job, fn: "other" }), false);
    assert.deepEqual(scheduleFromJob(job), {
      id: "sch1",
      title: "Reminder",
      prompt: "Ping me",
      timezone: "UTC",
      recurrence: { type: "once", at: 5000 },
      createdBy: "u1",
      nextRunAt: 5000,
      createdAt: 10_000,
    });
  });
});

describe("schedule job filtering", () => {
  it("filters and sorts schedules by next run", () => {
    const later = {
      id: "b",
      fn: "shell.schedule",
      time: 9000,
      payload,
      createdAt: 1,
    };
    const earlier = {
      id: "a",
      fn: "shell.schedule",
      time: 1000,
      payload,
      createdAt: 1,
    };
    const other = {
      id: "c",
      fn: "other",
      time: 500,
      payload: {},
      createdAt: 1,
    };
    assert.deepEqual(
      jobsToSchedules([later, other, earlier]).map(schedule => schedule.id),
      ["a", "b"],
    );
  });
});
