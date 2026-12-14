import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { imageResultMeta } from "../src/board/chrome/image-search-types";

describe("image search metadata", () => {
  it("formats known and unknown dimensions", () => {
    assert.equal(
      imageResultMeta({
        id: "1",
        title: "x",
        thumbnail: "",
        width: 640,
        height: 480,
        format: "JPEG",
        creator: null,
        license: null,
        licenseUrl: null,
        landingUrl: null,
        provider: null,
      }),
      "640×480 · JPEG",
    );
    assert.equal(
      imageResultMeta({
        id: "2",
        title: "x",
        thumbnail: "",
        width: null,
        height: null,
        format: "PNG",
        creator: null,
        license: null,
        licenseUrl: null,
        landingUrl: null,
        provider: null,
      }),
      "Unknown size · PNG",
    );
  });
});
