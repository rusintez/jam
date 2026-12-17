import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseMarkdown } from "../src/shell/thread/markdown/parse";

describe("markdown fenced code and tables", () => {
  it("parses fenced code blocks and Mermaid fences", () => {
    const blocks = parseMarkdown(
      "```ts\nconst x = 1;\n```\n\n```mermaid\ngraph TD\nA-->B\n```",
    );
    assert.equal(blocks.length, 2);
    assert.deepEqual(blocks[0], {
      type: "code",
      lang: "ts",
      code: "const x = 1;",
    });
    assert.equal(blocks[1]?.type, "code");
    if (blocks[1]?.type === "code") assert.equal(blocks[1].lang, "mermaid");
  });

  it("parses GFM tables with alignment and inline rows", () => {
    const blocks = parseMarkdown(
      "| Name | Score |\n| :--- | ---: |\n| Ada | 10 |\n| Bob | 20 |",
    );
    const table = blocks[0];
    assert.equal(table?.type, "table");
    if (table?.type === "table") {
      assert.deepEqual(table.headers, ["Name", "Score"]);
      assert.deepEqual(table.alignments, ["left", "right"]);
      assert.deepEqual(table.rows, [
        ["Ada", "10"],
        ["Bob", "20"],
      ]);
    }
  });
});

describe("markdown legacy and list blocks", () => {
  it("parses headings, tasks, and ordered lists", () => {
    const blocks = parseMarkdown("# Title\n\n- [x] Done\n1. First");
    assert.equal(blocks[0]?.type, "heading");
    const task = blocks[1];
    assert.equal(task?.type, "bullet");
    assert.equal(task?.type === "bullet" && task.checked, true);
    const ordered = blocks[2];
    assert.equal(ordered?.type, "bullet");
    assert.equal(ordered?.type === "bullet" && ordered.marker, "1.");
  });

  it("parses quotes and joins paragraph lines", () => {
    const blocks = parseMarkdown("> Quote\n\nA line\ncontinues here.");
    assert.equal(blocks[0]?.type, "blockquote");
    assert.deepEqual(blocks.at(-1), {
      type: "paragraph",
      text: "A line continues here.",
    });
  });
});
