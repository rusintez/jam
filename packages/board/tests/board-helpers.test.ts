import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import {
  curveControls,
  curveSamples,
  elbowPoints,
  gapDeltaFor,
  polylineMidpoint,
  roundedPath,
  sideNormal,
  sidePoint,
  simplifyRoute,
  snapAngle,
  trimTo,
} from "../src/board/engine/geometry";
import {
  curvePath,
  customElbowRoute,
  doglegEnd,
  doglegStart,
  normalizeRoute,
} from "../src/board/engine/routes";
import { toolKind } from "../src/board/engine/controls";
import {
  focusCode,
  objectAtPoint,
  pruneGroups,
  snapImageSize,
  suppressNextClick,
} from "../src/board/engine/dom";

const p = (x: number, y: number) => ({ x, y });

describe("board geometry helpers", () => {
  it("maps tools and box sides", () => {
    const box = { x: 10, y: 20, width: 100, height: 60 };
    assert.equal(toolKind("sticky"), "sticky");
    assert.equal(toolKind("text"), "text");
    assert.equal(toolKind("select"), null);
    assert.deepEqual(sidePoint(box, "n"), p(60, 20));
    assert.deepEqual(sidePoint(box, "s"), p(60, 80));
    assert.deepEqual(sidePoint(box, "e"), p(110, 50));
    assert.deepEqual(sidePoint(box, "w"), p(10, 50));
    assert.deepEqual(sideNormal("n"), p(0, -1));
    assert.deepEqual(sideNormal("s"), p(0, 1));
    assert.deepEqual(sideNormal("e"), p(1, 0));
    assert.deepEqual(sideNormal("w"), p(-1, 0));
  });

  it("builds straight and rounded paths", () => {
    assert.equal(roundedPath([p(0, 0), p(10, 0)]), "M 0 0 L 10 0");
    assert.match(roundedPath([p(0, 0), p(10, 0), p(10, 10)]), / Q /);
    assert.match(roundedPath([p(0, 0), p(0, 5), p(0, 10)]), / Q /);
  });

  it("finds midpoints across zero and multiple segments", () => {
    assert.deepEqual(polylineMidpoint([p(0, 0), p(10, 0)]), p(5, 0));
    assert.deepEqual(polylineMidpoint([p(0, 0), p(0, 0), p(10, 0)]), p(5, 0));
    assert.deepEqual(polylineMidpoint([p(0, 0)]), p(0, 0));
  });

  it("builds elbow routes in every orientation", () => {
    assert.ok(elbowPoints(p(0, 0), p(100, 100), p(1, 0), p(-1, 0)).length > 2);
    assert.ok(elbowPoints(p(0, 0), p(100, 100), p(0, 1), p(0, -1)).length > 2);
    assert.ok(elbowPoints(p(0, 0), p(100, 100), p(1, 0), p(0, -1)).length > 2);
    assert.ok(elbowPoints(p(0, 0), p(100, 100), p(0, 1), p(-1, 0)).length > 2);
  });

  it("simplifies duplicate and collinear points", () => {
    assert.deepEqual(
      simplifyRoute([p(0, 0), p(0, 0), p(5, 0), p(10, 0), p(10, 10)]),
      [p(0, 0), p(10, 0), p(10, 10)],
    );
    assert.deepEqual(simplifyRoute([p(0, 0), p(0, 5), p(0, 10)]), [
      p(0, 0),
      p(0, 10),
    ]);
  });

  it("trims and samples curves", () => {
    assert.deepEqual(trimTo(p(1, 1), p(1, 1), 5), p(1, 1));
    assert.deepEqual(trimTo(p(0, 0), p(10, 0), 100), p(5, 0));
    assert.equal(
      curveSamples(p(0, 0), p(0, 0), p(10, 0), p(10, 10), 2).length,
      3,
    );
    assert.match(curvePath(p(0, 0), p(10, 10), p(1, 0), null), /^M/);
    assert.deepEqual(
      curveControls(p(0, 0), p(10, 0), p(1, 0), null).c2,
      p(10, 0),
    );
  });

  it("snaps angles and images", () => {
    assert.deepEqual(snapAngle(p(0, 0), p(0, 0)), p(0, 0));
    const snapped = snapAngle(p(0, 0), p(10, 1));
    assert.ok(Math.abs(snapped.y) < 1e-9);
    assert.ok(snapped.x > 10);
    assert.deepEqual(snapImageSize(41, 39), { width: 40, height: 40 });
  });

  it("computes gap deltas on both axes", () => {
    const candidate = {
      axis: "x" as const,
      gap: 10,
      x1: 0,
      y1: 0,
      x2: 10,
      y2: 10,
      before: { x: 0, y: 0, width: 50, height: 50 },
      after: { x: 100, y: 0, width: 50, height: 50 },
    };
    assert.equal(
      gapDeltaFor(candidate, { x: 70, y: 0, width: 20, height: 20 }, "x"),
      90,
    );
    assert.equal(
      gapDeltaFor(candidate, { x: 0, y: 70, width: 20, height: 20 }, "y"),
      -100,
    );
    assert.equal(
      gapDeltaFor(
        {
          ...candidate,
          axis: "y",
          before: { x: 0, y: 0, width: 50, height: 50 },
          after: { x: 0, y: 100, width: 50, height: 50 },
        },
        { x: 0, y: 70, width: 20, height: 20 },
        "y",
      ),
      90,
    );
  });

  it("prunes empty and singleton groups", () => {
    assert.deepEqual(pruneGroups(undefined, new Set()), []);
    assert.deepEqual(
      pruneGroups(
        [
          { id: "a", objectIds: ["1", "2"] },
          { id: "b", objectIds: ["2"] },
        ],
        new Set(["2"]),
      ),
      [],
    );
    assert.deepEqual(
      pruneGroups([{ id: "a", objectIds: ["1", "2", "3"] }], new Set(["2"])),
      [{ id: "a", objectIds: ["1", "3"] }],
    );
  });

  it("adds doglegs on both axes and ends", () => {
    const route = [p(0, 0), p(100, 0)];
    assert.ok(doglegStart(route, true, 20).length > route.length);
    assert.ok(doglegStart([p(0, 0), p(0, 100)], false, 20).length > 2);
    assert.ok(doglegEnd(route, true, 20).length > route.length);
    assert.ok(doglegEnd([p(0, 0), p(0, 100)], false, 20).length > 2);
  });

  it("normalizes routes with horizontal and vertical stubs", () => {
    assert.deepEqual(normalizeRoute([p(0, 0)], p(1, 0), p(-1, 0)), [p(0, 0)]);
    assert.ok(
      normalizeRoute([p(0, 0), p(100, 50)], p(1, 0), p(-1, 0)).length > 2,
    );
    assert.ok(
      normalizeRoute([p(0, 0), p(50, 100)], p(0, 1), p(0, -1)).length > 2,
    );
    assert.ok(
      customElbowRoute(p(0, 0), p(100, 100), p(1, 0), p(-1, 0), [p(50, 50)])
        .length > 2,
    );
    assert.ok(
      customElbowRoute(p(0, 0), p(100, 100), p(1, 0), p(-1, 0), undefined)
        .length > 2,
    );
  });

  it("finds object hosts, focuses code, and suppresses clicks", () => {
    const host = document.createElement("div");
    host.dataset.objectId = "a";
    document.body.append(host);
    document.elementFromPoint = () => host;
    assert.equal(objectAtPoint(1, 1), "a");
    document.elementFromPoint = () => null;
    assert.equal(objectAtPoint(1, 1), null);

    const object = document.createElement("div");
    object.className = "board-object";
    const editor = document.createElement("div");
    editor.className = "board-editor";
    editor.innerHTML = "<pre><code>x</code></pre>";
    object.append(editor);
    document.body.append(object);
    document.body.append(document.createElement("div"));
    assert.equal(focusCode(), false);
    object.dataset.editing = "";
    assert.equal(focusCode(), true);

    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    const prevent = vi.spyOn(click, "preventDefault");
    suppressNextClick();
    window.dispatchEvent(click);
    assert.equal(prevent.mock.calls.length, 1);
    host.remove();
    object.remove();
  });
});
