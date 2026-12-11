import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IBoardSnapshot } from "@uikit/protocol";
import {
  boardCodeMeta,
  boardOutline,
  boardRead,
  boardRegion,
  boardSearch,
  parseAgentBoardContext,
  readBoardCode,
} from "../src/board-sense";

const snapshot: IBoardSnapshot = {
  doc: {
    version: 1,
    title: "Test board",
    objects: {
      a: { id: "a", kind: "sticky", text: "Ingest", color: "#fef3c7" },
      b: {
        id: "b",
        kind: "text",
        text: "const a = 1;\nconst b = 2;\nconsole.log(a + b);",
        html: '<pre><code class="language-ts">const a = 1;</code></pre>',
        color: "#111827",
      },
    },
    connectors: [],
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
};

describe("board-sense", () => {
  it("parses selection and viewport", () => {
    assert.deepEqual(
      parseAgentBoardContext(
        JSON.stringify({
          selected: ["b"],
          viewport: { x: 10, y: 20, zoom: 2 },
        }),
      ),
      { selected: ["b"], viewport: [10, 20, 2] },
    );
  });

  it("sanitizes invalid viewport numbers", () => {
    assert.deepEqual(
      parseAgentBoardContext(
        JSON.stringify({
          selected: [],
          viewport: { x: Number.NaN, y: Number.POSITIVE_INFINITY, zoom: 0 },
        }),
      ),
      { selected: [], viewport: [0, 0, 1] },
    );
  });

  it("recognizes code blocks", () => {
    const code = boardCodeMeta(snapshot.doc.objects.b);
    assert.equal(code?.lang, "ts");
    assert.equal(code?.lines, 3);
    assert.ok(code?.h);
  });

  it("puts selected objects first in the outline", () => {
    const outline = boardOutline(snapshot, {
      selected: ["b"],
      viewport: [0, 0, 1],
    });
    assert.equal(outline.objects[0]?.id, "b");
    assert.equal(outline.objects[0]?.code?.lang, "ts");
  });

  it("does not inline code bodies in board_read", () => {
    const read = boardRead(snapshot, ["b"]);
    assert.equal((read.objects[0] as { text: string }).text, "");
    assert.match((read.objects[0] as { hint: string }).hint, /board_code/);
  });
});

describe("board-sense ranges", () => {
  it("handles reversed or oversized code ranges", () => {
    const reversed = readBoardCode(snapshot, "b", 3, 1);
    assert.equal(reversed?.start, 3);
    assert.equal(reversed?.end, 3);
    assert.match(reversed?.text ?? "", /^3 /);
    assert.equal(readBoardCode(snapshot, "b", 99)?.start, 3);
  });
});

describe("board-sense limits", () => {
  it("caps outline and search limits", () => {
    const outline = boardOutline(
      snapshot,
      { selected: [], viewport: [0, 0, 1] },
      1,
    );
    assert.equal(outline.objects.length, 1);
    const search = boardSearch(snapshot, "const", 1);
    assert.equal(search.results.length, 1);
    assert.equal(boardSearch(snapshot, "const", -1).results.length, 1);
    assert.equal(
      boardOutline(snapshot, { selected: [], viewport: [0, 0, 1] }, -1).objects
        .length,
      1,
    );
  });
});

describe("board-sense code limits", () => {
  it("caps code pages at 120 lines", () => {
    const code = Array.from(
      { length: 150 },
      (_, index) => `line ${index + 1}`,
    ).join("\n");
    const long = {
      ...snapshot,
      doc: {
        ...snapshot.doc,
        objects: {
          ...snapshot.doc.objects,
          b: {
            ...snapshot.doc.objects.b,
            text: code,
            html: `<pre><code class="language-ts">${code}</code></pre>`,
          },
        },
      },
    };
    const first = readBoardCode(long, "b", 1);
    assert.equal(first?.start, 1);
    assert.equal(first?.end, 80);
    assert.equal(first?.more, 81);
    const all = readBoardCode(long, "b", 1, 200);
    assert.equal(all?.end, 120);
    assert.equal(all?.more, 121);
  });
});

describe("board-sense groups", () => {
  it("reports groups in outline and reads", () => {
    const grouped = {
      ...snapshot,
      doc: {
        ...snapshot.doc,
        groups: [{ id: "g1", objectIds: ["a", "b"] }],
      },
    };
    const outline = boardOutline(grouped, {
      selected: ["a"],
      viewport: [0, 0, 1],
    });
    assert.deepEqual(outline.groups, [{ id: "g1", objects: ["a", "b"] }]);
    const read = boardRead(grouped, ["a"]);
    assert.deepEqual(read.groups, [{ id: "g1", objects: ["a", "b"] }]);
  });

  it("deduplicates outline selections", () => {
    const outline = boardOutline(snapshot, {
      selected: ["b", "b"],
      viewport: [0, 0, 1],
    });
    assert.deepEqual(outline.sel, ["b"]);
    assert.equal(outline.objects[0]?.id, "b");
  });

  it("pages code with line numbers", () => {
    const page = readBoardCode(snapshot, "b", 2, 3);
    assert.equal(page?.start, 2);
    assert.equal(page?.end, 3);
    assert.match(page?.text ?? "", /^2 const b = 2;$/m);
  });
});

describe("board-sense search", () => {
  it("finds overlapping objects and clamps region limits", () => {
    const region = boardRegion(snapshot, {
      x: 90,
      y: 90,
      width: 40,
      height: 40,
    });
    assert.deepEqual(
      region.results.map(result => result.id),
      ["a"],
    );
    const one = boardRegion(
      snapshot,
      { x: 0, y: 0, width: 1_000, height: 1_000 },
      1,
    );
    assert.equal(one.results.length, 1);
    const negative = boardRegion(
      snapshot,
      { x: 0, y: 0, width: 1_000, height: 1_000 },
      -1,
    );
    assert.equal(negative.results.length, 1);
  });

  it("searches text and filters by region", () => {
    assert.equal(boardSearch(snapshot, "ingest").results[0]?.id, "a");
    assert.deepEqual(
      boardRegion(snapshot, {
        x: 0,
        y: 0,
        width: 300,
        height: 300,
      }).results.map(result => result.id),
      ["a"],
    );
  });
});
