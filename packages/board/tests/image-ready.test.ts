import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { waitForImages } from "../src/board/image-ready";

describe("image readiness", () => {
  it("resolves immediately for complete images", async () => {
    const image = new Image();
    Object.defineProperty(image, "complete", { value: true });
    await assert.doesNotReject(waitForImages([image], 10));
  });

  it("resolves when the bounded timeout expires", async () => {
    await assert.doesNotReject(waitForImages([new Image()], 5));
  });

  it("resolves on load and on error", async () => {
    const loaded = new Image();
    const failed = new Image();
    const pending = Promise.all([
      waitForImages([loaded], 100),
      waitForImages([failed], 100),
    ]);
    loaded.dispatchEvent(new Event("load"));
    failed.dispatchEvent(new Event("error"));
    await assert.doesNotReject(pending);
  });
});
