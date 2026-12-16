import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  firstOccurrence,
  isValidTimezone,
  nextOccurrenceAfter,
  zonedParts,
} from "../src/schedules/recurrence";

describe("schedule recurrence", () => {
  it("validates timezones and resolves local parts", () => {
    assert.equal(isValidTimezone("Europe/London"), true);
    assert.equal(isValidTimezone("Not/AZone"), false);
    const parts = zonedParts(Date.UTC(2026, 0, 15, 9, 0), "Europe/London");
    assert.equal(parts.hour, 9);
    assert.equal(parts.weekday, "thu");
  });

  it("computes daily occurrences across DST", () => {
    const before = Date.UTC(2026, 2, 28, 12, 0);
    const next = firstOccurrence(
      { type: "daily", time: "09:00" },
      "Europe/London",
      before,
    );
    assert.notEqual(next, null);
    const parts = zonedParts(next!, "Europe/London");
    assert.equal(parts.hour, 9);
    assert.equal(parts.minute, 0);
    assert.equal(parts.day, 29);
  });

  it("handles weekdays and selected weekdays", () => {
    const friday = Date.UTC(2026, 0, 2, 12, 0);
    const weekdayNext = nextOccurrenceAfter(
      { type: "weekdays", time: "09:00" },
      "UTC",
      friday,
    );
    assert.equal(zonedParts(weekdayNext!, "UTC").weekday, "mon");
    const mwf = nextOccurrenceAfter(
      { type: "weekly", days: ["mon", "wed", "fri"], time: "10:00" },
      "UTC",
      Date.UTC(2026, 0, 6, 11, 0),
    );
    assert.equal(zonedParts(mwf!, "UTC").weekday, "wed");
    assert.equal(zonedParts(mwf!, "UTC").hour, 10);
  });
});

describe("schedule recurrence edge cases", () => {
  it("returns null for once and advances intervals", () => {
    assert.equal(
      firstOccurrence({ type: "once", at: 1000 }, "UTC", 2000),
      null,
    );
    assert.equal(
      nextOccurrenceAfter({ type: "interval", everySeconds: 300 }, "UTC", 1000),
      301000,
    );
  });
});
