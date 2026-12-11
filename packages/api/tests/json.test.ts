import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseJson, parseJsonArray } from "../src/json";

describe("stored JSON", () => {
  it("parses valid values", () => {
    assert.deepEqual(parseJson('{"ok":true}', {}), { ok: true });
    assert.deepEqual(parseJsonArray('["a","b"]'), ["a", "b"]);
  });

  it("falls back for malformed values", () => {
    assert.deepEqual(parseJson("{", { safe: true }), { safe: true });
    assert.deepEqual(parseJsonArray("{"), []);
  });

  it("rejects non-array values for arrays", () => {
    assert.deepEqual(parseJsonArray('{"actions":[]}'), []);
  });
});
