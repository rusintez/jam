import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { renderProjectStyleGuidePrompt } from "../src/style-guides/service";

describe("project DESIGN.md style guide prompt", () => {
  it("omits the section when there is no guide", () => {
    assert.equal(renderProjectStyleGuidePrompt(null), undefined);
  });

  it("renders the style guide as a DESIGN.md prompt section", () => {
    const text = renderProjectStyleGuidePrompt({
      projectId: "p1",
      workspaceId: "w1",
      name: "DESIGN.md",
      content: "## Color\n- Primary: #111111",
      updatedBy: "u1",
      createdAt: 1,
      updatedAt: 2,
    });
    assert.ok(text);
    assert.match(text!, /Project style guide \(DESIGN\.md\)/);
    assert.match(text!, /<design-md>/);
    assert.match(text!, /Primary: #111111/);
    assert.ok(text!.includes("</design-md>"));
  });
});
