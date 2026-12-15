import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { encodeBoardWire, parseBoardWire } from "../src/board-wire/index";
import type { zBoardSnapshot } from "../src/index";
import type { z } from "zod";

type Snapshot = z.infer<typeof zBoardSnapshot>;

const make = (title: string, code: string): Snapshot => ({
  doc: {
    version: 1,
    title,
    objects: {
      a: {
        id: "a",
        kind: "sticky",
        text: "Ingest",
        color: "#fef3c7",
      },
      b: {
        id: "b",
        kind: "text",
        text: code,
        html: `<pre><code class="language-ts">${code}</code></pre>`,
        color: "#111827",
      },
    },
    connectors: [
      {
        id: "e1",
        from: { objectId: "a", side: "e" },
        to: { objectId: "b", side: "w" },
        label: "sends",
      },
    ],
    sizes: {
      a: { width: 200, height: 120 },
      b: { width: 480, height: 320 },
    },
    order: ["a", "b"],
  },
  positions: {
    a: { x: 100, y: 100 },
    b: { x: 400, y: 100 },
  },
});

const previous = make("Old", "const a = 1;\nconst b = 2;");
const current: Snapshot = {
  doc: {
    ...make("New", "const a = 1;\nconst b = 3;").doc,
    objects: {
      a: {
        id: "a",
        kind: "sticky",
        text: "Ingest v2",
        color: "#fef3c7",
      },
      b: {
        id: "b",
        kind: "text",
        text: "const a = 1;\nconst b = 3;",
        html: '<pre><code class="language-ts">const a = 1;\nconst b = 3;</code></pre>',
        color: "#111827",
      },
      c: {
        id: "c",
        kind: "rect",
        text: "API",
        color: "#dbeafe",
      },
    },
    connectors: [
      {
        id: "e2",
        from: { objectId: "a", side: "e" },
        to: { objectId: "c", side: "w" },
        label: "calls",
      },
    ],
    sizes: {
      a: { width: 200, height: 120 },
      b: { width: 480, height: 320 },
      c: { width: 180, height: 90 },
    },
    order: ["a", "b", "c"],
    groups: [{ id: "g1", objectIds: ["a", "c"] }],
  },
  positions: {
    a: { x: 140, y: 90 },
    b: { x: 400, y: 100 },
    c: { x: 700, y: 100 },
  },
};

describe("board-wire", () => {
  it("encodes a changed board as a compact delta", () => {
    const wire = encodeBoardWire(current, {
      rev: 44,
      baseRev: 41,
      previous,
      selected: ["a"],
      viewport: [0, 0, 1],
    });
    assert.equal(wire.b, 41);
    assert.equal(wire.r, 44);
    assert.deepEqual(wire.sel, ["a"]);
    assert.deepEqual(wire.vp, [0, 0, 1]);
    assert.deepEqual(wire.d.title, ["Old", "New"]);
    assert.ok(wire.d.o.some(row => row[0] === "~" && row[1] === "a"));
    assert.ok(wire.d.o.some(row => row[0] === "+" && row[2] === "r"));
    assert.ok(wire.d.o.some(row => row[0] === "~" && row[1] === "b"));
    assert.ok(wire.d.e.some(row => row[0] === "-" && row[1] === "e1"));
    assert.ok(wire.d.e.some(row => row[0] === "+" && row[1] === "e2"));
  });
});

describe("board-wire variants", () => {
  it("includes group changes", () => {
    const wire = encodeBoardWire(current, {
      rev: 44,
      baseRev: 41,
      previous,
    });
    assert.deepEqual(wire.d.g, [["+", "g1", ["a", "c"]]]);
  });

  it("keeps code bodies out of reset outlines", () => {
    const wire = encodeBoardWire(current, { rev: 44 });
    assert.equal(wire.d.reset, true);
    const codeRow = wire.d.o.find(row => row[0] === "+" && row[1] === "b");
    assert.ok(codeRow);
    assert.equal(codeRow[2], "c");
    if (codeRow[0] === "+") {
      assert.equal(codeRow[5], "const a = 1;\nconst b = 3;");
      assert.equal(codeRow[10]?.lang, "ts");
      assert.equal(codeRow[10]?.lines, 2);
    }
  });

  it("rejects malformed wire rows", () => {
    assert.throws(() =>
      parseBoardWire({
        v: 1,
        r: 1,
        b: 0,
        title: "x",
        n: 1,
        e: 0,
        sel: [],
        vp: [0, 0, 1],
        d: { o: [["+", "a", "nope"]], e: [] },
      }),
    );
  });
});

describe("board-wire groups", () => {
  it("emits group updates and removals", () => {
    const previousGroups = {
      ...current,
      doc: {
        ...current.doc,
        groups: [
          { id: "g1", objectIds: ["a"] },
          { id: "g2", objectIds: ["b"] },
        ],
      },
    };
    const currentGroups = {
      ...current,
      doc: {
        ...current.doc,
        groups: [{ id: "g1", objectIds: ["a", "c"] }],
      },
    };
    const wire = encodeBoardWire(currentGroups, {
      rev: 3,
      baseRev: 2,
      previous: previousGroups,
    });
    assert.deepEqual(wire.d.g, [
      ["~", "g1", { objectIds: ["a", "c"] }],
      ["-", "g2"],
    ]);
  });
});

describe("board-wire outlines", () => {
  it("caps reset outlines at 40 objects", () => {
    const objects: Snapshot["doc"]["objects"] = {};
    const sizes: Snapshot["doc"]["sizes"] = {};
    const positions: Snapshot["positions"] = {};
    for (let index = 0; index < 45; index += 1) {
      const id = `o${index}`;
      objects[id] = { id, kind: "sticky", text: id, color: "#fff" };
      sizes[id] = { width: 100, height: 100 };
      positions[id] = { x: index * 10, y: 0 };
    }
    const snapshot: Snapshot = {
      doc: {
        version: 1,
        title: "Many",
        objects,
        sizes,
        order: Object.keys(objects),
        connectors: [],
      },
      positions,
    };
    const wire = encodeBoardWire(snapshot, { rev: 1 });
    assert.equal(wire.n, 45);
    assert.equal(wire.d.o.length, 40);
    assert.equal(wire.d.reset, true);
  });
});

describe("board-wire limits", () => {
  it("clamps negative reset limits", () => {
    const wire = encodeBoardWire(current, { rev: 1, limit: -5 });
    assert.equal(wire.d.o.length, 1);
    assert.equal(wire.d.e.length, 1);
    assert.equal(wire.d.g.length, 1);
  });

  it("caps reset connectors and groups", () => {
    const base = make("Many links", "const x = 1;");
    const connectors = Array.from({ length: 45 }, (_, index) => ({
      id: `e${index}`,
      from: { objectId: "a", side: "e" as const },
      to: { objectId: "b", side: "w" as const },
    }));
    const groups = Array.from({ length: 45 }, (_, index) => ({
      id: `g${index}`,
      objectIds: ["a", "b"],
    }));
    const wire = encodeBoardWire(
      { ...base, doc: { ...base.doc, connectors, groups } },
      { rev: 1 },
    );
    assert.equal(wire.e, 45);
    assert.equal(wire.d.e.length, 40);
    assert.equal(wire.d.g.length, 40);
  });
});
