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

  it("uses object centers and excludes objects outside either axis", () => {
    const box = {
      ...doc,
      objects: {
        ...doc.objects,
        centerInside: object("centerInside", "rect"),
        topOutside: object("topOutside", "rect"),
        leftOutside: object("leftOutside", "rect"),
        negative: object("negative", "rect"),
        negativeY: object("negativeY", "rect"),
      },
      sizes: {
        ...doc.sizes,
        centerInside: { width: 100, height: 100 },
        topOutside: { width: 10, height: 10 },
        leftOutside: { width: 10, height: 10 },
        negative: { width: 10, height: 10 },
        negativeY: { width: 10, height: 10 },
      },
      order: [
        "s",
        "centerInside",
        "topOutside",
        "leftOutside",
        "negative",
        "negativeY",
      ],
    };
    assert.deepEqual(
      sectionContents("s", box, {
        s: { x: 0, y: 0 },
        centerInside: { x: 320, y: 220 },
        topOutside: { x: 100, y: 350 },
        leftOutside: { x: 450, y: 100 },
        negative: { x: -100, y: 100 },
        negativeY: { x: 100, y: -100 },
      }),
      ["centerInside"],
    );
  });

  it("never includes the section itself", () => {
    const self = {
      ...doc,
      objects: { ...doc.objects, s: object("s", "rect") },
    };
    assert.deepEqual(sectionContents("s", self, { s: { x: 0, y: 0 } }), []);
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
