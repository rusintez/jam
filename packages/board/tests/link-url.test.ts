import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { normalizeLinkUrl } from "../src/board/link-url";

describe("link URLs", () => {
  it("keeps web and mail links", () => {
    assert.equal(normalizeLinkUrl("https://x.dev/a"), "https://x.dev/a");
    assert.equal(normalizeLinkUrl("mailto:a@b.co"), "mailto:a@b.co");
  });

  it("adds https to bare domains", () => {
    assert.equal(normalizeLinkUrl("example.com"), "https://example.com");
  });

  it("rejects empty and unsafe values", () => {
    assert.equal(normalizeLinkUrl(""), null);
    assert.equal(normalizeLinkUrl("javascript:alert(1)"), null);
  });
});
