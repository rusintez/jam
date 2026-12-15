import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { viewportMetrics } from "../src/board/surface/viewport-metrics";

describe("visual viewport metrics", () => {
  it("uses visual viewport height and bottom offset", () => {
    assert.deepEqual(viewportMetrics(844, { height: 480, offsetTop: 0 }), {
      height: 480,
      bottom: 364,
    });
    assert.deepEqual(viewportMetrics(844, { height: 480, offsetTop: 20 }), {
      height: 480,
      bottom: 344,
    });
  });

  it("falls back cleanly without a usable visual viewport", () => {
    assert.deepEqual(viewportMetrics(844, null), { height: 844, bottom: 0 });
    assert.deepEqual(viewportMetrics(844, { height: 0 }), {
      height: 844,
      bottom: 0,
    });
    assert.deepEqual(viewportMetrics(844, { height: Number.NaN }), {
      height: 844,
      bottom: 0,
    });
    assert.deepEqual(
      viewportMetrics(844, { height: 600, offsetTop: Number.NaN }),
      { height: 600, bottom: 244 },
    );
    assert.deepEqual(viewportMetrics(844, { height: 900, offsetTop: 0 }), {
      height: 900,
      bottom: 0,
    });
  });
});
