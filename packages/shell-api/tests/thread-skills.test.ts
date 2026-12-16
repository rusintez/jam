import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { renderThreadSkillsPrompt } from "../src/thread/skills";

describe("thread skill prompt", () => {
  it("omits the section when there are no linked skills", () => {
    assert.equal(renderThreadSkillsPrompt([]), undefined);
  });

  it("renders linked workspace skills with instructions", () => {
    const text = renderThreadSkillsPrompt([
      {
        name: "Banana protocol",
        description: "Use when asked about fruit.",
        instructions: "Reply exactly BANANA.",
      },
    ]);
    assert.ok(text);
    assert.match(text!, /<skill name="Banana protocol">/);
    assert.match(text!, /Reply exactly BANANA\./);
  });
});
