import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  anchorFromViewportPoint,
  clampPercent,
  commentPinPosition,
  commentPopoverPlacement,
  EMPTY_PREVIEW_METRICS,
  parsePreviewMetrics,
  type IPreviewMetrics,
} from "../src/shell/engine/studio-comments";

const metrics = (patch: Partial<IPreviewMetrics> = {}): IPreviewMetrics => ({
  ...EMPTY_PREVIEW_METRICS,
  scrollWidth: 1000,
  scrollHeight: 2000,
  viewportWidth: 500,
  viewportHeight: 400,
  ...patch,
});

const message = (patch: Record<string, unknown> = {}) => ({
  type: "shell-preview:metrics",
  scrollX: 10,
  scrollY: 20,
  scrollWidth: 1000,
  scrollHeight: 2000,
  viewportWidth: 500,
  viewportHeight: 400,
  ...patch,
});

describe("preview metric validation", () => {
  it("rejects malformed messages", () => {
    assert.equal(parsePreviewMetrics(null), null);
    assert.equal(parsePreviewMetrics("x"), null);
    assert.equal(parsePreviewMetrics({ type: "other" }), null);
    assert.equal(parsePreviewMetrics(message({ viewportWidth: 0 })), null);
    assert.equal(parsePreviewMetrics(message({ scrollWidth: -1 })), null);
  });

  it("accepts valid bridge metrics", () => {
    const parsed = parsePreviewMetrics(message());
    assert.deepEqual(parsed, metrics({ scrollX: 10, scrollY: 20 }));
    assert.equal(parsePreviewMetrics(message({ scrollX: "1" })), null);
  });
});

describe("comment anchors", () => {
  it("clamps and converts viewport clicks to document anchors", () => {
    assert.equal(clampPercent(-5), 0);
    assert.equal(clampPercent(105), 100);
    assert.equal(clampPercent(12.345), 12.3);
    const anchor = anchorFromViewportPoint(
      { x: 50, y: 25 },
      metrics({ scrollX: 100, scrollY: 400 }),
    );
    assert.deepEqual(anchor, { x: 35, y: 25, space: "document" });
    assert.deepEqual(
      anchorFromViewportPoint({ x: 50, y: 50 }, EMPTY_PREVIEW_METRICS),
      { x: 50, y: 50, space: "viewport" },
    );
  });
});

describe("comment pins", () => {
  it("renders document anchors in viewport space as content scrolls", () => {
    const anchor = { x: 35, y: 30, space: "document" as const };
    assert.deepEqual(commentPinPosition(anchor, metrics()), {
      left: 70,
      top: 150,
    });
    assert.deepEqual(
      commentPinPosition(anchor, metrics({ scrollX: 100, scrollY: 400 })),
      { left: 50, top: 50 },
    );
  });

  it("keeps legacy and unmeasured anchors at stored percentages", () => {
    assert.equal(commentPinPosition({}, metrics()), null);
    assert.deepEqual(commentPinPosition({ x: 20, y: 30 }, metrics()), {
      left: 20,
      top: 30,
    });
    assert.deepEqual(
      commentPinPosition({ x: 20, y: 30, space: "document" }, null),
      { left: 20, top: 30 },
    );
    assert.deepEqual(
      commentPinPosition(
        { x: 20, y: 30, space: "document" },
        EMPTY_PREVIEW_METRICS,
      ),
      { left: 20, top: 30 },
    );
  });
});

describe("comment popover placement", () => {
  it("prefers beside and below the click when there is room", () => {
    assert.deepEqual(
      commentPopoverPlacement({
        point: { x: 100, y: 80 },
        stage: { width: 500, height: 400 },
        popover: { width: 220, height: 140 },
      }),
      { left: 110, top: 90 },
    );
  });

  it("flips above and left and clamps inside the stage", () => {
    assert.deepEqual(
      commentPopoverPlacement({
        point: { x: 450, y: 350 },
        stage: { width: 500, height: 400 },
        popover: { width: 220, height: 140 },
      }),
      { left: 220, top: 200 },
    );
    assert.deepEqual(
      commentPopoverPlacement({
        point: { x: 270, y: 10 },
        stage: { width: 300, height: 200 },
        popover: { width: 280, height: 180 },
      }),
      { left: 8, top: 8 },
    );
  });
});
