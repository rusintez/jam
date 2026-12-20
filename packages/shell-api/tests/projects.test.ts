import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  zProject,
  zProjectCreateInput,
  zProjectUpdateInput,
} from "../src/contracts";
import {
  DEFAULT_PROJECT_COLOR,
  DEFAULT_PROJECT_GLYPH,
  parseProjectColor,
  parseProjectGlyph,
} from "../src/projects/model";

describe("project appearance contracts", () => {
  it("accepts valid glyph and palette color values", () => {
    const project = {
      id: "prj-1",
      workspaceId: "w1",
      name: "Website",
      glyph: "rocket",
      color: "violet",
      createdAt: 1,
    };
    assert.equal(zProject.safeParse(project).success, true);
    assert.equal(
      zProjectCreateInput.safeParse({
        name: "Website",
        glyph: "code",
        color: "blue",
      }).success,
      true,
    );
    assert.equal(
      zProjectUpdateInput.safeParse({ glyph: "palette" }).success,
      true,
    );
    assert.equal(
      zProjectUpdateInput.safeParse({ glyph: "sparkles" }).success,
      true,
    );
  });
});

describe("project appearance validation", () => {
  it("rejects unknown glyphs, colors, and invalid input shapes", () => {
    assert.equal(
      zProjectCreateInput.safeParse({
        name: "Website",
        glyph: "Not an icon!",
      }).success,
      false,
    );
    assert.equal(
      zProjectUpdateInput.safeParse({ color: "neon" }).success,
      false,
    );
    assert.equal(
      zProject.safeParse({
        id: "p1",
        workspaceId: "w1",
        name: "Website",
        createdAt: 1,
      }).success,
      false,
    );
  });
  it("parses persisted values with defaults for legacy rows", () => {
    assert.equal(parseProjectGlyph("rocket"), "rocket");
    assert.equal(parseProjectGlyph("sparkles"), "sparkles");
    assert.equal(parseProjectColor("pink"), "pink");
    assert.equal(parseProjectGlyph("Bad glyph!"), DEFAULT_PROJECT_GLYPH);
    assert.equal(parseProjectColor(null), DEFAULT_PROJECT_COLOR);
  });
});
