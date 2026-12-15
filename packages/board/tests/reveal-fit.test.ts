import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { fitsInViewport } from "../src/board/engine/reveal";

const visible = { left: 0, top: 40, right: 390, bottom: 760 };

describe("object reveal fit", () => {
  it("allows reveal when the object fits the visible canvas", () => {
    assert.equal(
      fitsInViewport({ left: 100, top: 100, right: 300, bottom: 240 }, visible),
      true,
    );
    assert.equal(
      fitsInViewport({ left: 0, top: 40, right: 390, bottom: 760 }, visible),
      true,
    );
  });

  it("skips reveal when either dimension exceeds the viewport", () => {
    assert.equal(
      fitsInViewport({ left: 0, top: 0, right: 640, bottom: 420 }, visible),
      false,
    );
    assert.equal(
      fitsInViewport({ left: 100, top: 0, right: 200, bottom: 900 }, visible),
      false,
    );
  });
});
