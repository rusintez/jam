import assert from "node:assert/strict";
import type { IProjectGlyph } from "@uikit/shell-api/contracts";
import { describe, it } from "vitest";
import {
  lucideIconId,
  lucideIconLabel,
  loadLucideCatalog,
  loadLucideIcon,
} from "../src/shell/engine/lucide-catalog";
import {
  DEFAULT_PROJECT_COLOR,
  DEFAULT_PROJECT_GLYPH,
  PROJECT_COLOR_OPTIONS,
  PROJECT_GLYPH_OPTIONS,
  findProjectGlyphIcon,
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
    assert.equal(findProjectGlyphIcon("missing" as IProjectGlyph), null);
    assert.equal(lucideIconId("BookOpen"), "book-open");
    assert.equal(lucideIconId("ALargeSmall"), "a-large-small");
    assert.equal(lucideIconLabel("book-open"), "Book Open");
    assert.equal(projectColorValue("violet"), "var(--project-violet)");
    assert.equal(projectColorValue("gray"), "var(--project-gray)");
  });

  it("lazy loads the complete Lucide icon catalog", async () => {
    const catalog = await loadLucideCatalog();
    assert.ok(catalog.length > 1500);
    assert.ok(catalog.some(option => option.id === "sparkles"));
    assert.ok((await loadLucideIcon("rocket")) !== null);
    assert.equal(await loadLucideIcon("not-a-real-lucide-icon"), null);
  });
});
