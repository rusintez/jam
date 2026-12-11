import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { imageHeaders } from "../src/image-headers";

describe("image headers", () => {
  const headers = imageHeaders("image/svg+xml");

  it("sets the content type and cache policy", () => {
    assert.equal(headers["content-type"], "image/svg+xml");
    assert.equal(headers["cache-control"], "public, max-age=3600");
  });

  it("prevents sniffing and same-origin SVG execution", () => {
    assert.equal(headers["x-content-type-options"], "nosniff");
    assert.equal(headers["cross-origin-resource-policy"], "same-origin");
    assert.match(headers["content-security-policy"], /default-src 'none'/);
    assert.match(headers["content-security-policy"], /sandbox/);
  });
});
