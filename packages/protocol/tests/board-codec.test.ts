import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  boardWireToSnapshot,
  decodeBoard,
  encodeBoard,
} from "../src/board-codec";
import type { zBoardSnapshot } from "../src/index";
import type { z } from "zod";

type Snapshot = z.infer<typeof zBoardSnapshot>;

const snapshot: Snapshot = {
  doc: {
    version: 1,
    title: "Launch | plan",
    objects: {
      a: {
        id: "a",
        kind: "sticky",
        text: 'Ship "alpha" | beta\nnext line',
        color: "#fef3c7",
        textColor: "#111111",
        align: "center",
        fontSize: "m",
      },
      b: {
        id: "b",
        kind: "rect",
        text: "API",
        color: "#dbeafe",
        locked: true,
        hidden: true,
      },
    },
    connectors: [
      {
        id: "e1",
        from: { objectId: "a", side: "e" },
        to: { objectId: "b", side: "w" },
        join: "elbow",
        label: "depends | on",
        start: "none",
        end: "arrow",
      },
    ],
    sizes: {
      a: { width: 220, height: 140 },
      b: { width: 180, height: 90 },
    },
    order: ["a", "b"],
    groups: [{ id: "g1", objectIds: ["a", "b"] }],
  },
  positions: {
    a: { x: 100, y: 80 },
    b: { x: 400, y: 300 },
  },
};

describe("board-codec", () => {
  it("round trips the canonical board fields", () => {
    const wire = decodeBoard(encodeBoard(snapshot));
    assert.equal(wire.title, snapshot.doc.title);
    assert.equal(wire.objects.length, 2);
    assert.deepEqual(wire.objects[0]?.point, [100, 80]);
    assert.equal(wire.objects[0]?.text, snapshot.doc.objects.a?.text);
    assert.equal(wire.connectors[0]?.label, "depends | on");
    const decoded = boardWireToSnapshot(wire);
    assert.deepEqual(decoded.doc.order, ["a", "b"]);
    assert.deepEqual(decoded.doc.sizes.b, { width: 180, height: 90 });
    assert.equal(decoded.doc.connectors[0]?.to.objectId, "b");
    assert.deepEqual(decoded.doc.groups, snapshot.doc.groups);
    assert.equal(decoded.doc.objects.b?.locked, true);
    assert.equal(decoded.doc.objects.b?.hidden, true);
  });

  it("rejects an invalid object kind", () => {
    assert.throws(() =>
      decodeBoard('B|1|"x"\nO|a|not-a-kind|0,0|10,10|"x"|#fff'),
    );
  });
});
