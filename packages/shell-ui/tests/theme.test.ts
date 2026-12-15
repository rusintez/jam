import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  parseThemePreference,
  resolveTheme,
  themeLabel,
} from "../src/shell/engine/theme";

describe("theme preference parsing", () => {
  it("accepts known values and falls back to system", () => {
    assert.equal(parseThemePreference("light"), "light");
    assert.equal(parseThemePreference("dark"), "dark");
    assert.equal(parseThemePreference("system"), "system");
    assert.equal(parseThemePreference("sepia"), "system");
    assert.equal(parseThemePreference(null), "system");
  });
});

describe("theme resolution", () => {
  it("resolves explicit and system themes", () => {
    assert.equal(resolveTheme("light", true), "light");
    assert.equal(resolveTheme("dark", false), "dark");
    assert.equal(resolveTheme("system", true), "dark");
    assert.equal(resolveTheme("system", false), "light");
  });

  it("labels preferences", () => {
    assert.equal(themeLabel("light"), "Light");
    assert.equal(themeLabel("dark"), "Dark");
    assert.equal(themeLabel("system"), "System");
  });
});
