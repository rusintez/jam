import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { resourceNoticeText } from "../src/thread/notices";

describe("thread system notices", () => {
  it("formats resource actions with friendly labels", () => {
    assert.equal(
      resourceNoticeText({
        actorName: "Alice",
        action: "added",
        kind: "sandbox",
        name: "Workspace",
      }),
      'Alice added workspace "Workspace" to this thread',
    );
    assert.equal(
      resourceNoticeText({
        actorName: "Alice",
        action: "removed",
        kind: "jam_board",
        name: "Roadmap",
      }),
      'Alice removed board "Roadmap" from this thread',
    );
    assert.equal(
      resourceNoticeText({
        actorName: "CoS",
        action: "updated",
        kind: "skill",
        name: "Old name",
        nextName: "New name",
      }),
      'CoS renamed skill "Old name" to "New name"',
    );
    assert.equal(
      resourceNoticeText({
        actorName: "Alice",
        action: "updated",
        kind: "connector",
        name: "CRM",
      }),
      'Alice updated connector "CRM"',
    );
    assert.equal(
      resourceNoticeText({
        actorName: "Alice",
        action: "deleted",
        kind: "skill",
        name: "Research",
      }),
      'Alice deleted skill "Research"',
    );
  });
});
