import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { normalizeLinkUrl } from "../src/board/link-url";

describe("link URLs", () => {
  it("keeps web and mail links and trims surrounding space", () => {
    assert.equal(normalizeLinkUrl("https://x.dev/a"), "https://x.dev/a");
    assert.equal(normalizeLinkUrl("http://x.dev/a"), "http://x.dev/a");
    assert.equal(normalizeLinkUrl("HTTPS://X.DEV/a"), "HTTPS://X.DEV/a");
    assert.equal(normalizeLinkUrl("  https://x.dev/a  "), "https://x.dev/a");
    assert.equal(normalizeLinkUrl("mailto:a@b.co"), "mailto:a@b.co");
    assert.equal(normalizeLinkUrl("MAILTO:A@B.CO"), "MAILTO:A@B.CO");
  });

  it("adds https to bare domains", () => {
    assert.equal(normalizeLinkUrl("example.com"), "https://example.com");
    assert.equal(
      normalizeLinkUrl("sub.example.co/path?q=1"),
      "https://sub.example.co/path?q=1",
    );
  });

  it("rejects empty and unsafe values", () => {
    assert.equal(normalizeLinkUrl(""), null);
    assert.equal(normalizeLinkUrl("   "), null);
    assert.equal(normalizeLinkUrl("javascript:alert(1)"), null);
    assert.equal(normalizeLinkUrl("example.c"), null);
    assert.equal(normalizeLinkUrl("prefix example.com"), null);
    assert.equal(normalizeLinkUrl("ftp://example.com"), null);
    assert.equal(normalizeLinkUrl("localhost"), null);
    assert.equal(normalizeLinkUrl("see example.com"), null);
  });
});
