import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  clampImageTransform,
  INITIAL_IMAGE_TRANSFORM,
  panImageBy,
  pinchImage,
  pointMidpoint,
  wheelZoomFactor,
  zoomImageAt,
} from "../src/shell/engine/image-zoom";

const viewport = { width: 400, height: 400 };
const image = { width: 400, height: 400 };

describe("image zoom bounds", () => {
  it("clamps scale and pan bounds to the image", () => {
    assert.deepEqual(
      clampImageTransform({ scale: 0.2, x: 50, y: -50 }, viewport, image),
      { scale: 1, x: 0, y: 0 },
    );
    const zoomed = clampImageTransform(
      { scale: 2, x: 999, y: -999 },
      viewport,
      image,
    );
    assert.deepEqual(zoomed, { scale: 2, x: 200, y: -200 });
  });

  it("keeps the focal point anchored while zooming", () => {
    const next = zoomImageAt(INITIAL_IMAGE_TRANSFORM, viewport, image, 2, {
      x: 100,
      y: 0,
    });
    assert.deepEqual(next, { scale: 2, x: -100, y: 0 });
  });
});

describe("image pan and pinch gestures", () => {
  it("pans within bounds", () => {
    const zoomed = { scale: 2, x: 0, y: 0 };
    assert.deepEqual(panImageBy(zoomed, viewport, image, 50, -30), {
      scale: 2,
      x: 50,
      y: -30,
    });
    assert.deepEqual(panImageBy(zoomed, viewport, image, 500, -500), {
      scale: 2,
      x: 200,
      y: -200,
    });
  });

  it("zooms and pans together during a pinch", () => {
    const next = pinchImage(
      INITIAL_IMAGE_TRANSFORM,
      { x: 0, y: 0 },
      { x: 40, y: 20 },
      2,
      viewport,
      image,
    );
    assert.deepEqual(next, { scale: 2, x: 40, y: 20 });
    assert.deepEqual(pointMidpoint({ x: -10, y: 0 }, { x: 10, y: 20 }), {
      x: 0,
      y: 10,
    });
    assert.ok(wheelZoomFactor(-100) > 1);
    assert.ok(wheelZoomFactor(100) < 1);
  });
});
