import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  alignOf,
  boundsOf,
  canChangeFontSize,
  COLORS,
  colorPaletteForObjects,
  colorForKind,
  EDGE_COLORS,
  gridWorldSpacing,
  normalizeConnectorColor,
  connectorStyle,
  fontSizeOf,
  fontSizePx,
  loadSaved,
  normalizeSavedColor,
  saveNow,
  STORAGE_KEY,
  type BoardDoc,
  type BoardObject,
} from "../src/board/model";
import { zPoint, zViewport } from "../src/schema";

const makeObject = (patch: Partial<BoardObject> = {}): BoardObject => ({
  id: "o-1",
  kind: "text",
  text: "Hello",
  color: "shape-white",
  ...patch,
});

const screen = (zoom: number) =>
  Math.round(gridWorldSpacing(zoom) * zoom * 100) / 100;

describe("board model", () => {
  it("defaults text alignment and font size", () => {
    const object = makeObject();
    assert.equal(alignOf(object), "left");
    assert.equal(fontSizeOf(object), "m");
  });

  it("keeps shape alignment centered by default", () => {
    const object = makeObject({ kind: "rect" });
    assert.equal(alignOf(object), "center");
  });

  it("honors explicit alignment and font size", () => {
    assert.equal(alignOf(makeObject({ align: "right" })), "right");
    assert.equal(fontSizeOf(makeObject({ fontSize: "xl" })), "xl");
  });

  it("always keeps section text left-aligned", () => {
    assert.equal(alignOf(makeObject({ kind: "section" })), "left");
    assert.equal(
      alignOf(makeObject({ kind: "section", align: "center" })),
      "left",
    );
  });

  it("only allows label sizing on text and shapes", () => {
    assert.equal(canChangeFontSize(makeObject()), true);
    assert.equal(canChangeFontSize(makeObject({ kind: "sticky" })), false);
    assert.equal(canChangeFontSize(makeObject({ kind: "image" })), false);
  });

  it("resolves pixel sizes only for label-bearing kinds", () => {
    assert.equal(typeof fontSizePx(makeObject()), "number");
    assert.equal(fontSizePx(makeObject({ kind: "rect" })), 18);
    assert.equal(fontSizePx(makeObject({ kind: "sticky" })), undefined);
  });

  it("applies connector defaults", () => {
    const style = connectorStyle({
      id: "c-1",
      from: { objectId: "o-1", side: "e" },
      to: { objectId: "o-2", side: "w" },
    });
    assert.equal(style.join, "curve");
    assert.equal(style.dash, "solid");
    assert.equal(style.color, "shape-gray");
  });
});

describe("legacy colors", () => {
  it("migrates legacy sticky and shape colors", () => {
    const sticky = makeObject({
      kind: "sticky",
      color: "yellow" as BoardObject["color"],
    });
    normalizeSavedColor(sticky);
    assert.equal(sticky.color, "sticker-yellow");
    const shape = makeObject({
      kind: "rect",
      color: "pink" as BoardObject["color"],
    });
    normalizeSavedColor(shape);
    assert.equal(shape.color, "shape-magenta-tint");
  });

  it("falls back for unknown colors by kind", () => {
    const sticky = makeObject({
      kind: "sticky",
      color: "#ff00ff" as BoardObject["color"],
    });
    normalizeSavedColor(sticky);
    assert.equal(sticky.color, "sticker-yellow");
    const shape = makeObject({
      kind: "ellipse",
      color: "#ff00ff" as BoardObject["color"],
    });
    normalizeSavedColor(shape);
    assert.equal(shape.color, "shape-blue-tint");
  });

  it("moves legacy text colors and clears invalid ones", () => {
    const text = makeObject({ color: "blue" as BoardObject["color"] });
    normalizeSavedColor(text);
    assert.equal(text.color, "shape-white");
    assert.equal(text.textColor, "blue");
    const shape = makeObject({
      kind: "rect",
      textColor: "not-a-color" as BoardObject["textColor"],
    });
    normalizeSavedColor(shape);
    assert.equal(shape.textColor, undefined);
  });
});

describe("legacy image colors", () => {
  it("resets image colors", () => {
    const image = makeObject({ kind: "image", color: "shape-red" });
    normalizeSavedColor(image);
    assert.equal(image.color, "shape-white");
    assert.equal(image.textColor, undefined);
  });
});

describe("saved-value schemas", () => {
  it("accepts finite points", () => {
    assert.deepEqual(zPoint.parse({ x: 1, y: 2 }), { x: 1, y: 2 });
  });

  it("rejects invalid viewports", () => {
    assert.equal(zViewport.safeParse({ x: 0, y: 0, zoom: 0 }).success, false);
  });
});

describe("palette", () => {
  it("derives arrow colors from figure borders", () => {
    assert.equal(EDGE_COLORS["shape-red"].stroke, "#bd2914");
    assert.equal(EDGE_COLORS["shape-red-tint"].stroke, "#f34822");
    assert.equal(normalizeConnectorColor("ink"), "shape-gray");
    assert.equal(normalizeConnectorColor("red"), "shape-red");
  });

  it("matches the sticker fill and tinted label", () => {
    const salmon = COLORS["sticker-salmon"];
    assert.equal(salmon.fill, "#ffafa3");
    assert.equal(salmon.ink, "#332321");
  });

  it("flips to white text on dark figure fills", () => {
    assert.equal(COLORS["shape-red"].ink, "#ffffff");
    assert.equal(COLORS["shape-red"].border, "#bd2914");
    assert.equal(COLORS["shape-orange"].ink, "#33200d");
  });

  it("uses the solid fill as the tint border", () => {
    const red = COLORS["shape-red-tint"];
    assert.equal(red.fill, "#ffc7c2");
    assert.equal(red.border, "#f34822");
    assert.equal(red.ink, "#332827");
  });

  it("hides the text palette for code blocks", () => {
    const code = makeObject({ html: "<pre><code>const a = 1;</code></pre>" });
    assert.equal(colorPaletteForObjects([code]), null);
  });

  it("classifies sticker and figure selections", () => {
    assert.equal(
      colorPaletteForObjects([makeObject({ kind: "sticky" })]),
      "sticker",
    );
    assert.equal(
      colorPaletteForObjects([makeObject({ kind: "diamond" })]),
      "shape",
    );
    assert.equal(colorPaletteForObjects([makeObject()]), "text");
  });
});

describe("dot grid", () => {
  it("resets below eight projected pixels", () => {
    assert.equal(gridWorldSpacing(1), 24);
    assert.equal(screen(0.335), 8.04);
    assert.equal(screen(0.3), 28.8);
    assert.equal(screen(0.279), 26.78);
  });

  it("snaps back to sixteen when zooming in", () => {
    assert.equal(screen(4 / 3), 16);
    assert.equal(screen(1.2), 28.8);
    assert.equal(screen(1.44), 17.28);
  });
});

describe("palette migration", () => {
  it("migrates legacy colors by object kind", () => {
    const sticky = makeObject({
      kind: "sticky",
      color: "yellow" as BoardObject["color"] as never,
    });
    const shape = makeObject({ kind: "rect", color: "blue" as never });
    const text = makeObject({ kind: "text", color: "lavender" as never });
    normalizeSavedColor(sticky);
    normalizeSavedColor(shape);
    normalizeSavedColor(text);
    assert.equal(sticky.color, "sticker-yellow");
    assert.equal(shape.color, "shape-blue-tint");
    assert.equal(text.color, "shape-white");
    assert.equal(text.textColor, "lavender");
  });
});

describe("palette selection", () => {
  it("classifies homogeneous selections", () => {
    assert.equal(colorPaletteForObjects([]), null);
    assert.equal(
      colorPaletteForObjects([makeObject(), makeObject({ id: "o-2" })]),
      "text",
    );
    assert.equal(
      colorPaletteForObjects([makeObject({ kind: "sticky", id: "o-3" })]),
      "sticker",
    );
    assert.equal(
      colorPaletteForObjects([makeObject({ kind: "rect", id: "o-4" })]),
      "shape",
    );
    assert.equal(
      colorPaletteForObjects([
        makeObject({ id: "o-5" }),
        makeObject({ kind: "rect", id: "o-6" }),
      ]),
      null,
    );
  });

  it("hides the palette for code text", () => {
    assert.equal(
      colorPaletteForObjects([
        makeObject({ html: "<pre><code>x</code></pre>" }),
      ]),
      null,
    );
  });
});

describe("kind colors", () => {
  it("falls back to a sensible fill per kind", () => {
    assert.equal(colorForKind("sticky"), "sticker-yellow");
    assert.equal(colorForKind("ellipse"), "shape-blue-tint");
    assert.equal(colorForKind("image"), "shape-white");
  });
});

describe("board bounds", () => {
  const doc: BoardDoc = {
    version: 1,
    title: "Test",
    objects: {},
    connectors: [],
    sizes: {
      a: { width: 100, height: 50 },
      b: { width: 40, height: 30 },
    },
    order: ["a", "b"],
  };

  it("returns null without positioned sizes", () => {
    assert.equal(boundsOf([], doc, {}), null);
    assert.equal(boundsOf(["missing"], doc, {}), null);
  });

  it("spans positioned objects and skips missing ones", () => {
    assert.deepEqual(
      boundsOf(["a", "b", "missing"], doc, {
        a: { x: 10, y: 20 },
        b: { x: 200, y: 100 },
      }),
      { x: 10, y: 20, width: 230, height: 110 },
    );
  });
});

describe("saved board restore", () => {
  it("normalizes colors and drops invalid connectors", () => {
    const doc: BoardDoc = {
      version: 1,
      title: "Saved",
      objects: {
        a: makeObject({
          id: "a",
          kind: "rect",
          color: "pink" as BoardObject["color"],
        }),
        b: makeObject({ id: "b", kind: "rect" }),
      },
      connectors: [
        {
          id: "good",
          from: { objectId: "a", side: "e" },
          to: { objectId: "b", side: "w" },
        },
        {
          id: "bad",
          from: { objectId: "a", side: "e" },
          to: { objectId: "missing", side: "w" },
        },
      ],
      sizes: {
        a: { width: 100, height: 50 },
        b: { width: 100, height: 50 },
      },
      order: ["a", "b"],
    };
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        doc,
        positions: { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } },
      }),
    );
    const saved = loadSaved();
    assert.ok(saved);
    assert.equal(saved.doc.objects.a?.color, "shape-magenta-tint");
    assert.equal(saved.doc.connectors.length, 1);
    assert.equal(saved.doc.connectors[0]?.id, "good");
    localStorage.removeItem(STORAGE_KEY);
  });
});

describe("saved board validation", () => {
  it("rejects malformed and mismatched data", () => {
    localStorage.setItem(STORAGE_KEY, "{not-json");
    assert.equal(loadSaved(), null);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ doc: { version: 2 }, positions: {} }),
    );
    assert.equal(loadSaved(), null);
    localStorage.removeItem(STORAGE_KEY);
  });
});

describe("saved board round trip", () => {
  it("restores doc, positions, and viewport", () => {
    const doc: BoardDoc = {
      version: 1,
      title: "Round trip",
      objects: { a: makeObject({ id: "a" }) },
      connectors: [],
      sizes: { a: { width: 100, height: 50 } },
      order: ["a"],
    };
    saveNow(doc, { a: { x: 4, y: 8 } }, { x: 10, y: 20, zoom: 1.5 });
    const saved = loadSaved();
    assert.ok(saved);
    assert.equal(saved.doc.title, "Round trip");
    assert.deepEqual(saved.positions.a, { x: 4, y: 8 });
    assert.deepEqual(saved.viewport, { x: 10, y: 20, zoom: 1.5 });
    localStorage.removeItem(STORAGE_KEY);
  });
});

describe("model defensive branches", () => {
  it("normalizes section colors", () => {
    const section = makeObject({ kind: "section", color: "shape-blue" });
    normalizeSavedColor(section);
    assert.equal(section.color, "shape-white");
    assert.equal(section.textColor, undefined);
  });

  it("rejects saves with missing fields and bad waypoints", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ doc: {}, positions: {} }),
    );
    assert.equal(loadSaved(), null);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        doc: { version: 1, objects: {}, sizes: {}, order: ["missing"] },
        positions: {},
      }),
    );
    assert.equal(loadSaved(), null);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        doc: {
          version: 1,
          objects: { a: makeObject({ id: "a" }) },
          sizes: { a: { width: 10, height: 10 } },
          order: ["a"],
          connectors: [
            {
              id: "c-1",
              from: { objectId: "a", side: "e" },
              to: { objectId: "a", side: "w" },
              waypoints: [{ x: 1, y: 1 }, { x: null, y: 2 }, null],
            },
          ],
        },
        positions: { a: { x: 0, y: 0 } },
      }),
    );
    const saved = loadSaved();
    assert.deepEqual(saved?.doc.connectors[0]?.waypoints, [{ x: 1, y: 1 }]);
    localStorage.removeItem(STORAGE_KEY);
  });

  it("swallows storage write failures", () => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error("quota");
    };
    try {
      assert.doesNotThrow(() =>
        saveNow(
          {
            version: 1,
            title: "x",
            objects: {},
            connectors: [],
            sizes: {},
            order: [],
          },
          {},
          { x: 0, y: 0, zoom: 1 },
        ),
      );
    } finally {
      Storage.prototype.setItem = setItem;
    }
  });
});

describe("saved board malformed field branches", () => {
  it("rejects missing positions, objects, sizes, and order", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ doc: { version: 1 } }));
    assert.equal(loadSaved(), null);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ positions: {} }));
    assert.equal(loadSaved(), null);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ doc: { version: 1 }, positions: {} }),
    );
    assert.equal(loadSaved(), null);
    localStorage.removeItem(STORAGE_KEY);
  });
});
