import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parsePageQuery } from "../src/pagination";

describe("page query", () => {
  it("uses defaults", () => {
    assert.deepEqual(parsePageQuery(new URL("https://x/agent")), {
      before: undefined,
      limit: 30,
    });
  });

  it("clamps limits and truncates fractions", () => {
    assert.equal(parsePageQuery(new URL("https://x?a&limit=999")).limit, 100);
    assert.equal(parsePageQuery(new URL("https://x?limit=0")).limit, 1);
    assert.equal(parsePageQuery(new URL("https://x?limit=4.8")).limit, 4);
  });

  it("ignores malformed values", () => {
    assert.deepEqual(parsePageQuery(new URL("https://x?limit=abc")), {
      before: undefined,
      limit: 30,
    });
    assert.equal(
      parsePageQuery(new URL("https://x?before=abc")).before,
      undefined,
    );
    assert.equal(
      parsePageQuery(new URL("https://x?before=-3")).before,
      undefined,
    );
  });
});
