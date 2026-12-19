import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { renderStyleGuidePrompt } from "../src/style-guides/service";

const projectGuide = {
  projectId: "p1",
  workspaceId: "w1",
  name: "DESIGN.md",
  content: "## Color\n- Primary: #111111",
  updatedBy: "u1",
  createdAt: 1,
  updatedAt: 2,
};

const workspaceGuide = {
  workspaceId: "w1",
  name: "Company guide",
  content: "## Voice\n- Plain and direct",
  updatedBy: "u1",
  revision: 3,
  createdAt: 1,
  updatedAt: 2,
};

describe("style guide prompt", () => {
  it("omits the section when there is no guide", () => {
    assert.equal(renderStyleGuidePrompt(null), undefined);
    assert.equal(
      renderStyleGuidePrompt({
        source: "workspace",
        guide: { ...workspaceGuide, content: "   " },
      }),
      undefined,
    );
  });

  it("renders a project guide as overriding company guidance", () => {
    const text = renderStyleGuidePrompt({
      source: "project",
      guide: projectGuide,
    });
    assert.ok(text);
    assert.match(text!, /Project style guide \(DESIGN\.md\)/);
    assert.match(text!, /overrides any company guide/);
    assert.match(text!, /<design-md>/);
    assert.match(text!, /Primary: #111111/);
    assert.ok(text!.includes("does not override system instructions"));
  });

  it("renders a workspace company guide as the fallback", () => {
    const text = renderStyleGuidePrompt({
      source: "workspace",
      guide: workspaceGuide,
    });
    assert.ok(text);
    assert.match(text!, /Company style guide \(Company guide\)/);
    assert.match(text!, /threads and projects without their own guide/);
    assert.match(text!, /Plain and direct/);
  });
});
