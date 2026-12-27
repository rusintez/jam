import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  capabilitiesFor,
  messageText,
  summaryLine,
  toInboxRow,
  toThreadSummary,
} from "../src/db/rows";

describe("shell row conversions", () => {
  it("summarizes message parts and text", () => {
    assert.equal(
      messageText([
        { type: "text", text: "hello" },
        { type: "markdown", markdown: "world" },
        { type: "tool" },
      ]),
      "hello world",
    );
    assert.equal(
      messageText([
        { type: "text", text: "Review" },
        { type: "mention", kind: "site", id: "s1", label: "Q1 launch site" },
      ]),
      "Review @Q1 launch site",
    );
    assert.equal(summaryLine("  hello \n world  "), "hello world");
    assert.equal(summaryLine("abcdef", 4), "abc…");
  });

  it("converts thread rows and inbox rows", () => {
    const summary = toThreadSummary(
      {
        id: "t1",
        workspace_id: "w1",
        project_id: null,
        kind: "thread",
        title: "Title",
        read_only: 0,
        created_by: "u1",
        last_message_at: 12,
        last_summary: "Hi",
        last_author_name: "Ada",
        created_at: 1,
        agent_status: "approval",
        plan_mode: 1,
      },
      [],
    );
    assert.equal(summary.readOnly, false);
    assert.equal(summary.agentStatus, "approval");
    assert.equal(summary.planMode, true);
    assert.equal(toInboxRow(summary)?.lastSummary, "Hi");
    assert.equal(toInboxRow({ ...summary, lastMessageAt: null }), null);
    assert.equal(capabilitiesFor(true).cos, true);
    assert.equal(capabilitiesFor(false).cos, false);
  });
});
