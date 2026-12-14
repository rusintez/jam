import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { sectionContents } from "../src/board/section";
import type { BoardDoc, BoardObject } from "../src/board/model";

const object = (id: string, kind: BoardObject["kind"]): BoardObject => ({
  id,
  kind,
  text: "",
  color: "shape-white",
});
const doc: BoardDoc = {
  version: 1,
  title: "Sections",
  objects: {
    s: object("s", "section"),
    inside: object("inside", "rect"),
    outside: object("outside", "rect"),
    nested: object("nested", "section"),
  },
  connectors: [],
  sizes: {
    s: { width: 400, height: 300 },
    inside: { width: 100, height: 100 },
    outside: { width: 100, height: 100 },
    nested: { width: 100, height: 100 },
  },
  order: ["s", "inside", "outside", "nested"],
};

describe("section contents", () => {
  it("returns objects whose centers are inside", () => {
    assert.deepEqual(
      sectionContents("s", doc, {
        s: { x: 0, y: 0 },
        inside: { x: 50, y: 50 },
        outside: { x: 500, y: 500 },
        nested: { x: 20, y: 20 },
      }),
      ["inside"],
    );
  });

  it("handles a missing section", () => {
    assert.deepEqual(sectionContents("missing", doc, {}), []);
  });
});

describe("section boundary and missing data", () => {
  it("includes centers exactly on the boundary", () => {
    const edgeDoc = {
      ...doc,
      sizes: { ...doc.sizes, inside: { width: 0, height: 0 } },
    };
    assert.deepEqual(
      sectionContents("s", edgeDoc, {
        s: { x: 0, y: 0 },
        inside: { x: 0, y: 0 },
      }),
      ["inside"],
    );
    assert.deepEqual(
      sectionContents("s", edgeDoc, {
        s: { x: 0, y: 0 },
        inside: { x: 400, y: 300 },
      }),
      ["inside"],
    );
  });

  it("skips objects without geometry and sections", () => {
    const broken = {
      ...doc,
      objects: { ...doc.objects, inside: undefined },
    } as never;
    assert.deepEqual(
      sectionContents("s", broken, {
        s: { x: 0, y: 0 },
        outside: { x: 0, y: 0 },
      }),
      ["outside"],
    );
    assert.deepEqual(sectionContents("s", doc, { s: { x: 0, y: 0 } }), []);
  });
});
