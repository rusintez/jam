import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { thumbnailFit } from "../src/board/thumbnail-fit";

describe("thumbnail fit", () => {
  it("centers a board inside the frame", () => {
    assert.deepEqual(
      thumbnailFit({ x: 100, y: 100, width: 200, height: 100 }, 500, 400, 50),
      { zoom: 1, x: 50, y: 50 },
    );
  });

  it("zooms out for a board larger than the frame", () => {
    const fit = thumbnailFit(
      { x: 0, y: 0, width: 1_000, height: 500 },
      500,
      400,
      50,
    );
    assert.equal(fit.zoom, 0.4);
    assert.equal(fit.x, 50);
    assert.equal(fit.y, 100);
  });

  it("returns a safe identity for zero-sized frames", () => {
    assert.deepEqual(
      thumbnailFit({ x: 10, y: 10, width: 100, height: 100 }, 0, 0),
      { zoom: 1, x: 0, y: 0 },
    );
    assert.deepEqual(
      thumbnailFit({ x: 10, y: 10, width: 100, height: 100 }, 0, 400),
      { zoom: 1, x: 0, y: 0 },
    );
    assert.deepEqual(
      thumbnailFit({ x: 10, y: 10, width: 100, height: 100 }, 500, 0),
      { zoom: 1, x: 0, y: 0 },
    );
  });

  it("limits zoom by padded height for tall boards", () => {
    const fit = thumbnailFit(
      { x: 0, y: 0, width: 100, height: 1_000 },
      500,
      400,
      50,
    );
    assert.equal(fit.zoom, 0.3);
    assert.equal(fit.y, 50);
  });

  it("uses the limiting dimension even when a board is sub-pixel thin", () => {
    const fit = thumbnailFit(
      { x: 0, y: 0, width: 0.5, height: 1000 },
      400,
      400,
    );
    assert.ok(fit.zoom < 0.5);
  });

  it("never crops the board by zooming above 1", () => {
    assert.equal(
      thumbnailFit({ x: 0, y: 0, width: 10, height: 10 }, 500, 400).zoom,
      1,
    );
  });
});
