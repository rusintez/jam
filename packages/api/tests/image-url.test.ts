import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { isWikimediaSource, isWikimediaUrl } from "../src/image-url";

describe("Wikimedia URL validation", () => {
  it("accepts https wikimedia hosts", () => {
    assert.equal(isWikimediaUrl("https://upload.wikimedia.org/a.png"), true);
  });

  it("rejects other protocols and hosts", () => {
    assert.equal(isWikimediaUrl("http://upload.wikimedia.org/a.png"), false);
    assert.equal(isWikimediaUrl("https://evilwikimedia.org/a.png"), false);
    assert.equal(
      isWikimediaUrl("https://wikimedia.org.evil.test/a.png"),
      false,
    );
  });

  it("bounds proxy source length", () => {
    assert.equal(
      isWikimediaSource(`https://upload.wikimedia.org/${"a".repeat(2_000)}`),
      false,
    );
  });

  it("rejects malformed URLs", () => {
    assert.equal(isWikimediaUrl("not a url"), false);
  });
});
