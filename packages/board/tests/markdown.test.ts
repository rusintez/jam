import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  htmlToMarkdown,
  setMarkdownTask,
  markdownPreview,
  markdownToHtml,
  markdownToText,
} from "../src/board/markdown";

describe("markdown rendering", () => {
  it("renders headings, emphasis, lists, quotes, rules, and tables", () => {
    const html = markdownToHtml(`# Title

**bold** *italic* ~~gone~~

- one
- two

> quote

---

| A | B |
|---|---|
| 1 | 2 |`);
    assert.match(html, /<h1>Title<\/h1>/);
    assert.match(html, /<strong>bold<\/strong>/);
    assert.match(html, /<em>italic<\/em>/);
    assert.match(html, /<del>gone<\/del>/);
    assert.match(html, /<ul>/);
    assert.match(html, /<blockquote>/);
    assert.match(html, /<hr>/);
    assert.match(html, /<table>/);
    assert.match(html, /<td>1<\/td>/);
  });

  it("renders fenced code with language classes", () => {
    const html = markdownToHtml("```ts\nconst x = 1;\n```");
    assert.match(html, /<pre><code class="language-ts">/);
    assert.match(html, /const x = 1;/);
  });

  it("supports task lists without enabling arbitrary inputs", () => {
    const html = markdownToHtml("- [x] done\n- [ ] todo");
    assert.match(html, /type="checkbox"/);
    assert.match(html, /checked/);
    assert.doesNotMatch(html, /disabled/);
    assert.doesNotMatch(html, /<input(?![^>]*type="checkbox")/);
  });

  it("sanitizes scripts, events, and unsafe links", () => {
    const html = markdownToHtml(
      "<script>alert(1)</script>\n\n[x](javascript:alert(1))\n\n<img src=x onerror=alert(1)>",
    );
    assert.doesNotMatch(html, /script/i);
    assert.doesNotMatch(html, /onerror/i);
    assert.doesNotMatch(html, /javascript:/i);
  });

  it("keeps safe links and local images", () => {
    const html = markdownToHtml(
      "[site](https://example.com)\n\n![alt](/api/assets/doc/a)",
    );
    assert.match(html, /target="_blank"/);
    assert.match(html, /rel="noreferrer noopener"/);
    assert.match(html, /src="\/api\/assets\/doc\/a"/);
  });

  it("uses hard breaks for single newlines", () => {
    assert.match(markdownToHtml("one\ntwo"), /one<br>two/);
  });

  it("handles CJK and emoji", () => {
    const html = markdownToHtml("# 你好 👋\n\n- 項目");
    assert.match(html, /你好 👋/);
    assert.match(html, /項目/);
  });
});

describe("markdown text and round trip", () => {
  it("converts markdown to plain text", () => {
    assert.equal(markdownToText("# Hi\n\n**there**"), "Hi\nthere");
    assert.equal(markdownPreview("# Hi\n\n**there**"), "Hi there");
    assert.match(markdownPreview("x".repeat(200)), /…$/);
  });

  it("round-trips common rich text through markdown", () => {
    const html = htmlToMarkdown(
      '<h2>Title</h2><p><strong>Bold</strong> and <em>italic</em></p><ul><li>one</li><li>two</li></ul><pre><code class="language-ts">const x = 1;</code></pre>',
    );
    assert.match(html, /## Title/);
    assert.match(html, /\*\*Bold\*\*/);
    assert.match(html, /\*italic\*/);
    assert.match(html, /-\s+one/);
    assert.match(html, /```ts/);
    const back = markdownToHtml(html);
    assert.match(back, /<h2>Title<\/h2>/);
    assert.match(back, /<strong>Bold<\/strong>/);
    assert.match(back, /<li>one<\/li>/);
  });

  it("preserves code fences and link targets across a round trip", () => {
    const source =
      "[docs](https://example.com)\n\n```js\nconsole.log('x');\n```";
    const round = htmlToMarkdown(markdownToHtml(source));
    assert.match(round, /\[docs\]\(https:\/\/example.com\)/);
    assert.match(round, /```js/);
    assert.match(round, /console\.log\('x'\)/);
  });

  it("normalizes empty and whitespace-only input", () => {
    assert.equal(markdownToHtml(""), "");
    assert.equal(markdownToText("   "), "");
    assert.equal(htmlToMarkdown(undefined), "");
  });
});

describe("markdown quirks", () => {
  it("handles nested lists, ordered lists, and escapes", () => {
    const html = markdownToHtml("1. one\n2. two\n   - nested\n\n\\*literal\\*");
    assert.match(html, /<ol>/);
    assert.match(html, /<ul>/);
    assert.match(html, /nested/);
    assert.match(html, /\*literal\*/);
  });

  it("handles CRLF, malformed fences, and empty code blocks", () => {
    const html = markdownToHtml("line\r\n\r\n```\nunclosed");
    assert.match(html, /line/);
    assert.match(html, /<pre><code>/);
  });

  it("strips event attributes from raw HTML blocks", () => {
    const html = markdownToHtml('<div onclick="x">raw</div>');
    assert.match(html, /<div>raw<\/div>/);
    assert.doesNotMatch(html, /onclick/i);
  });

  it("renders safe data images copied from the image tool", () => {
    const html = markdownToHtml("![dot](data:image/png;base64,AAAA)");
    assert.match(html, /data:image\/png;base64,AAAA/);
  });
});

describe("markdown task toggling", () => {
  it("updates only the requested task line", () => {
    const source = "- [ ] one\n- [x] two\n- [ ] three";
    assert.equal(
      setMarkdownTask(source, 0, true),
      "- [x] one\n- [x] two\n- [ ] three",
    );
    assert.equal(
      setMarkdownTask(source, 1, false),
      "- [ ] one\n- [ ] two\n- [ ] three",
    );
    assert.equal(setMarkdownTask(source, 9, true), source);
  });

  it("handles ordered and indented task lists", () => {
    const source = "1. [ ] one\n  - [x] nested";
    assert.equal(
      setMarkdownTask(source, 1, false),
      "1. [ ] one\n  - [ ] nested",
    );
  });
});
