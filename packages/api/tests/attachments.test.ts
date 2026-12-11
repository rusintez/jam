import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  SAFE_INLINE_MIME,
  attachmentFilename,
  isAgentAttachment,
} from "../src/attachments";

describe("attachment validation", () => {
  it("accepts complete attachments", () => {
    assert.equal(
      isAgentAttachment({ id: "a", name: "x", mime: "image/png", size: 3 }),
      true,
    );
  });

  it("only treats raster images as safe inline", () => {
    assert.equal(SAFE_INLINE_MIME.has("image/png"), true);
    assert.equal(SAFE_INLINE_MIME.has("image/webp"), true);
    assert.equal(SAFE_INLINE_MIME.has("image/svg+xml"), false);
    assert.equal(SAFE_INLINE_MIME.has("text/html"), false);
  });

  it("sanitizes attachment filenames", () => {
    assert.equal(attachmentFilename('a"b\r\nc'), "a_b__c");
    assert.equal(attachmentFilename("a\\"), "a_");
    assert.equal(attachmentFilename("日本語.pdf"), "___.pdf");
    assert.equal(attachmentFilename(undefined), "attachment");
    assert.equal(attachmentFilename("x".repeat(300)).length, 200);
  });

  it("rejects partial or malformed values", () => {
    assert.equal(isAgentAttachment(null), false);
    assert.equal(isAgentAttachment({}), false);
    assert.equal(
      isAgentAttachment({ id: "a", name: "x", mime: "image/png", size: NaN }),
      false,
    );
  });
});
