import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  scheduleRecurrenceLabel,
  scheduleRunText,
} from "../src/shell/engine/schedules";

describe("schedule display helpers", () => {
  it("labels recurrences", () => {
    assert.equal(scheduleRecurrenceLabel({ type: "once", at: 1 }), "Once");
    assert.equal(
      scheduleRecurrenceLabel({ type: "daily", time: "09:00" }),
      "Daily at 09:00",
    );
    assert.equal(
      scheduleRecurrenceLabel({ type: "weekdays", time: "09:00" }),
      "Weekdays at 09:00",
    );
    assert.equal(
      scheduleRecurrenceLabel({
        type: "weekly",
        days: ["mon", "wed"],
        time: "10:30",
      }),
      "Mon, Wed at 10:30",
    );
    assert.equal(
      scheduleRecurrenceLabel({ type: "interval", everySeconds: 3600 }),
      "Every 1h",
    );
  });

  it("formats run times", () => {
    assert.equal(typeof scheduleRunText(Date.UTC(2026, 0, 1)), "string");
  });
});
