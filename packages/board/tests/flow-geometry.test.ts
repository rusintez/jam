import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  edgeKey,
  edgeMidpoint,
  edgePath,
  nodeOfPort,
  portPoint,
  sideOfPort,
} from "../src/flow/flow";

const box = (x: number, y: number) => ({ x, y, width: 220, height: 92 });

describe("flow geometry", () => {
  it("handles ports and edge keys", () => {
    assert.equal(nodeOfPort("intake:out"), "intake");
    assert.equal(sideOfPort("intake:out"), "out");
    assert.deepEqual(portPoint(box(10, 20), "in"), { x: 10, y: 66 });
    assert.deepEqual(portPoint(box(10, 20), "out"), { x: 230, y: 66 });
    assert.equal(edgeKey({ from: "a:out", to: "b:in" }), "a:out->b:in");
  });

  it("draws every edge style forward and backward", () => {
    const a = box(0, 0);
    const b = box(500, 180);
    const back = box(-200, 300);
    for (const style of ["straight", "curve", "elbow"] as const) {
      assert.match(edgePath(a, b, style), /^M /);
      assert.match(edgePath(a, back, style), /^M /);
      assert.ok(edgeMidpoint(a, b, style));
    }
  });
});
