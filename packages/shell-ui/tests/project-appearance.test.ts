import assert from "node:assert/strict";
import type { IProjectGlyph } from "@uikit/shell-api/contracts";
import { describe, it } from "vitest";
import {
  DEFAULT_PROJECT_COLOR,
  DEFAULT_PROJECT_GLYPH,
  PROJECT_COLOR_OPTIONS,
  PROJECT_GLYPH_OPTIONS,
  projectColorValue,
  projectGlyphIcon,
} from "../src/shell/engine/project-appearance";

describe("project appearance options", () => {
  it("offers unique Lucide glyph and theme color choices", () => {
    assert.equal(
      new Set(PROJECT_GLYPH_OPTIONS.map(option => option.id)).size,
      PROJECT_GLYPH_OPTIONS.length,
    );
    assert.equal(
      new Set(PROJECT_COLOR_OPTIONS.map(option => option.id)).size,
      PROJECT_COLOR_OPTIONS.length,
    );
    assert.ok(PROJECT_GLYPH_OPTIONS.length >= 20);
    assert.ok(
      PROJECT_GLYPH_OPTIONS.some(option => option.id === DEFAULT_PROJECT_GLYPH),
    );
    assert.ok(
      PROJECT_COLOR_OPTIONS.some(option => option.id === DEFAULT_PROJECT_COLOR),
    );
  });
  it("resolves glyph icons and theme color variables", () => {
    assert.equal(projectGlyphIcon("rocket"), projectGlyphIcon("rocket"));
    assert.notEqual(projectGlyphIcon("rocket"), projectGlyphIcon("folder"));
    assert.equal(
      projectGlyphIcon("missing" as IProjectGlyph),
      projectGlyphIcon("folder"),
    );
    assert.equal(projectColorValue("violet"), "var(--project-violet)");
    assert.equal(projectColorValue("gray"), "var(--project-gray)");
  });
});
