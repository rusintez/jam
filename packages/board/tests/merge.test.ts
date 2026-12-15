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

describe("merge filtering and partial entries", () => {
  it("filters deleted and unknown ids out of order choices", () => {
    const base = doc("Board", 0);
    const local = doc("Board", 0);
    local.doc.order = ["a", "ghost"];
    const remote = doc("Board", 0);
    const fromRemoteBase = mergeSnapshots(base, local, remote);
    assert.deepEqual(fromRemoteBase.doc.order, ["a"]);
    const withGhostRemote = doc("Board", 0);
    withGhostRemote.doc.order = ["a", "ghost"];
    const fromLocalBase = mergeSnapshots(base, base, withGhostRemote);
    assert.deepEqual(fromLocalBase.doc.order, ["a"]);
    const divergentLocal = doc("Board", 0);
    divergentLocal.doc.order = ["a", "ghost"];
    const divergentRemote = doc("Board", 0);
    divergentRemote.doc.order = [];
    assert.deepEqual(
      mergeSnapshots(base, divergentLocal, divergentRemote).doc.order,
      ["a"],
    );
  });

  it("handles one-sided order changes without unioning", () => {
    const base = doc("Board", 0);
    const local = doc("Board", 0);
    base.doc.objects.b = {
      id: "b",
      kind: "sticky",
      text: "B",
      color: "sticker-yellow",
    };
    base.doc.sizes.b = { width: 10, height: 10 };
    base.positions.b = { x: 1, y: 1 };
    base.doc.order = ["a", "b"];
    const remote = structuredClone(base);
    local.doc.objects = structuredClone(base.doc.objects);
    local.doc.sizes = structuredClone(base.doc.sizes);
    local.positions = structuredClone(base.positions);
    local.doc.order = ["b", "a"];
    assert.deepEqual(mergeSnapshots(base, base, local).doc.order, ["b", "a"]);
    const omitted = structuredClone(base);
    omitted.doc.order = ["a"];
    assert.deepEqual(mergeSnapshots(base, omitted, remote).doc.order, ["a"]);
  });

  it("preserves the union order when remote adds an existing object", () => {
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
      item.doc.sizes.b = { width: 10, height: 10 };
      item.positions.b = { x: 1, y: 1 };
      item.doc.order = ["a", "b"];
    }
    local.doc.order = ["b", "a"];
    remote.doc.objects.c = {
      id: "c",
      kind: "sticky",
      text: "C",
      color: "sticker-yellow",
    };
    remote.doc.sizes.c = { width: 10, height: 10 };
    remote.positions.c = { x: 2, y: 2 };
    remote.doc.order = ["a", "b", "c"];
    assert.deepEqual(mergeSnapshots(base, local, remote).doc.order, [
      "b",
      "a",
      "c",
    ]);
  });

  it("skips entries missing any object, size, or position", () => {
    const base = doc("Board", 0);
    const local = doc("Board", 0);
    local.doc.objects.x = {
      id: "x",
      kind: "rect",
      text: "X",
      color: "shape-white",
    };
    local.doc.sizes.x = { width: 10, height: 10 };
    local.positions.x = { x: 5, y: 5 };
    const missingObject = structuredClone(local);
    delete missingObject.doc.objects.x;
    const withoutObject = mergeSnapshots(base, missingObject, base);
    assert.equal(withoutObject.positions.x, undefined);
    const missingSize = structuredClone(local);
    delete missingSize.doc.sizes.x;
    const withoutSize = mergeSnapshots(base, missingSize, base);
    assert.equal(withoutSize.positions.x, undefined);
    const missingPosition = structuredClone(local);
    delete missingPosition.positions.x;
    const withoutPosition = mergeSnapshots(base, missingPosition, base);
    assert.equal(withoutPosition.doc.sizes.x, undefined);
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
