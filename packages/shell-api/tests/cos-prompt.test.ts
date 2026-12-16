import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { cosSystemPrompt } from "../src/mcp/cos";

describe("Chief of Staff system prompt", () => {
  it("centres delegation, organization, synthesis, and follow-up", () => {
    const prompt = cosSystemPrompt("ws-123");
    assert.match(prompt, /Chief of Staff/);
    assert.match(prompt, /ws-123/);
    assert.match(prompt, /delegate/i);
    assert.match(prompt, /projects/i);
    assert.match(prompt, /send_thread_message/);
    assert.match(prompt, /read_thread/);
    assert.match(prompt, /schedule_create/);
    assert.match(prompt, /always available/i);
    assert.match(prompt, /TL;DR/);
    assert.match(prompt, /go back-and-forth/i);
  });
});
