import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { mergeSnapshots } from "../src/board/merge";
import type { BoardStateDoc } from "../src/board/model";

const doc = (title: string, x: number, text = "A"): BoardStateDoc => ({
  doc: {
    version: 1,
    title,
    objects: {
      a: { id: "a", kind: "rect", text, color: "shape-blue-tint" },
    },
    connectors: [],
    sizes: { a: { width: 100, height: 50 } },
    order: ["a"],
  },
  positions: { a: { x, y: 0 } },
});

describe("three-way board merge", () => {
  it("keeps local movement and remote text edits", () => {
    const base = doc("Board", 0);
    const local = doc("Board", 100);
    const remote = doc("Board", 0, "Remote");
    const merged = mergeSnapshots(base, local, remote);
    assert.equal(merged.positions.a?.x, 100);
    assert.equal(merged.doc.objects.a?.text, "Remote");
  });

  it("prefers the local side when both edit the same field", () => {
    const merged = mergeSnapshots(
      doc("Board", 0),
      doc("Local", 0),
      doc("Remote", 0),
    );
    assert.equal(merged.doc.title, "Local");
  });

  it("uses local order when only local order changed", () => {
    const base = doc("Board", 0);
    const local = doc("Board", 0);
    const remote = doc("Board", 0);
    for (const item of [base, local, remote]) {
      item.doc.objects.b = {
        id: "b",
        kind: "sticky",
        text: "B",
        color: "sticker-yellow",
      };
      item.doc.sizes.b = { width: 50, height: 50 };
      item.positions.b = { x: 1, y: 1 };
      item.doc.order = ["a", "b"];
    }
    local.doc.order = ["b", "a"];
    const merged = mergeSnapshots(base, local, remote);
    assert.deepEqual(merged.doc.order, ["b", "a"]);
  });

  it("keeps objects added on the remote side", () => {
    const base = doc("Board", 0);
    const local = doc("Board", 10);
    const remote = doc("Board", 0);
    remote.doc.objects.b = {
      id: "b",
      kind: "sticky",
      text: "Remote add",
      color: "sticker-yellow",
    };
    remote.doc.sizes.b = { width: 100, height: 100 };
    remote.positions.b = { x: 200, y: 0 };
    remote.doc.order.push("b");
    const merged = mergeSnapshots(base, local, remote);
    assert.equal(merged.doc.objects.b?.text, "Remote add");
    assert.deepEqual(merged.doc.order, ["a", "b"]);
  });

  it("drops an object deleted locally", () => {
    const base = doc("Board", 0);
    const local = doc("Board", 0);
    delete local.doc.objects.a;
    delete local.doc.sizes.a;
    delete local.positions.a;
    local.doc.order = [];
    const merged = mergeSnapshots(base, local, base);
    assert.equal(merged.doc.objects.a, undefined);
    assert.deepEqual(merged.doc.order, []);
  });
});

describe("merge order conflicts", () => {
  it("unions local and remote order when both diverge from base", () => {
    const base = doc("Board", 0);
    const local = doc("Board", 0);
    const remote = doc("Board", 0);
    for (const item of [base, local, remote]) {
      item.doc.objects.b = {
        id: "b",
        kind: "sticky",
        text: "B",
        color: "sticker-yellow",
      };
      item.doc.sizes.b = { width: 50, height: 50 };
      item.positions.b = { x: 1, y: 1 };
      item.doc.objects.c = {
        id: "c",
        kind: "sticky",
        text: "C",
        color: "sticker-yellow",
      };
      item.doc.sizes.c = { width: 50, height: 50 };
      item.positions.c = { x: 2, y: 2 };
      item.doc.order = ["a", "b", "c"];
    }
    local.doc.order = ["b", "a", "c"];
    remote.doc.order = ["a", "c", "b"];
    const merged = mergeSnapshots(base, local, remote);
    assert.deepEqual([...new Set(merged.doc.order)].toSorted(), [
      "a",
      "b",
      "c",
    ]);
  });
});
