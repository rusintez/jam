import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  parseVersion,
  reloadForVersion,
  versionMismatch,
} from "../src/app/auto-update";

describe("parseVersion", () => {
  it("reads a non-empty string version", () => {
    assert.equal(parseVersion({ version: "abc" }), "abc");
    assert.equal(parseVersion({ version: "" }), null);
    assert.equal(parseVersion({ version: 1 }), null);
    assert.equal(parseVersion(null), null);
  });
});

describe("versionMismatch", () => {
  it("flags only a different present version", () => {
    assert.equal(versionMismatch("a", "b"), true);
    assert.equal(versionMismatch("a", "a"), false);
    assert.equal(versionMismatch("a", null), false);
  });
});

describe("reloadForVersion", () => {
  it("reloads once for a new version and skips remembered versions", () => {
    const values: Record<string, string> = {
      "shell:reload-version": "v3",
    };
    const storage = {
      getItem: (key: string) => values[key] ?? null,
      setItem: (key: string, value: string) => {
        values[key] = value;
      },
    };
    let reloads = 0;
    const reload = () => {
      reloads += 1;
    };
    reloadForVersion("v3", { storage, reload });
    assert.equal(reloads, 0);
    reloadForVersion("v2", { storage, reload });
    reloadForVersion("v2", { storage, reload });
    assert.equal(reloads, 1);
    assert.equal(values["shell:reload-version"], "v2");
  });
});
