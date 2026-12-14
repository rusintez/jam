import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import {
  CODE_LANGUAGES,
  currentCodeElement,
  detectLanguage,
  getCodeHighlighterRevision,
  highlightCode,
  highlightRichHtml,
  languageFromClass,
  loadCodeHighlighter,
  normalizeLanguage,
  subscribeCodeHighlighter,
} from "../src/board/code";
import { highlight } from "../src/board/code-highlight";

describe("code language detection", () => {
  it("normalizes aliases and rejects unknown values", () => {
    assert.equal(normalizeLanguage("TS"), "typescript");
    assert.equal(normalizeLanguage("js"), "javascript");
    assert.equal(normalizeLanguage("shell"), "bash");
    assert.equal(normalizeLanguage("plain"), "plain");
    assert.equal(normalizeLanguage(null), null);
    assert.equal(normalizeLanguage("brainfuck"), null);
  });

  it("detects each supported language family", () => {
    assert.equal(detectLanguage(""), "plain");
    assert.equal(detectLanguage('{"a":1}'), "json");
    assert.equal(detectLanguage("{not json}"), "plain");
    assert.equal(detectLanguage("<div>hi</div>"), "markup");
    assert.equal(detectLanguage("# heading\n- item"), "plain");
    assert.equal(detectLanguage("def foo():\n  return 1"), "python");
    assert.equal(detectLanguage("SELECT * FROM users"), "sql");
    assert.equal(detectLanguage("#!/bin/sh\necho hi"), "bash");
    assert.equal(detectLanguage(".foo { color: red; }"), "css");
    assert.equal(detectLanguage("interface X { a: string }"), "typescript");
    assert.equal(detectLanguage("const x = () => 1"), "javascript");
    assert.equal(detectLanguage("just prose"), "plain");
  });

  it("parses language classes and offers every language", () => {
    assert.equal(languageFromClass("language-TS other"), "typescript");
    assert.equal(languageFromClass("language-unknown"), null);
    assert.equal(languageFromClass(null), null);
    assert.deepEqual(
      CODE_LANGUAGES.map(item => item.value),
      [
        "auto",
        "javascript",
        "typescript",
        "markup",
        "css",
        "json",
        "python",
        "bash",
        "sql",
        "plain",
      ],
    );
  });
});

describe("code highlighting", () => {
  it("highlights known grammars and rejects unknown ones", () => {
    assert.match(highlight("const x = 1", "typescript") ?? "", /token/);
    assert.equal(highlight("x", "brainfuck" as never), null);
  });

  it("escapes plain code before the highlighter loads", () => {
    assert.equal(highlightCode("<b>&", "plain"), "&lt;b&gt;&amp;");
    assert.equal(highlightCode("<b>&", "auto"), "&lt;b&gt;&amp;");
  });

  it("loads the highlighter, notifies subscribers, and exposes revision", async () => {
    let calls = 0;
    const unsubscribe = subscribeCodeHighlighter(() => {
      calls += 1;
    }, false);
    const before = getCodeHighlighterRevision();
    await loadCodeHighlighter();
    assert.ok(getCodeHighlighterRevision() > before);
    assert.ok(calls > 0);
    unsubscribe();
    await loadCodeHighlighter();
    assert.equal(calls, 1);
  });

  it("highlights rich HTML code blocks and adds gutters", async () => {
    await loadCodeHighlighter();
    const html = highlightRichHtml(
      '<pre><code class="language-ts">const x = 1;</code><code>const y = 2;</code></pre>',
    );
    assert.match(html, /board-code-block/);
    assert.match(html, /board-code-lines/);
    assert.match(html, /language-typescript/);
    assert.match(html, /token keyword/);
    assert.match(html, /const/);
  });

  it("returns untouched HTML without code blocks and handles empty input", () => {
    assert.equal(highlightRichHtml(undefined), "");
    assert.equal(highlightRichHtml("<p>plain</p>"), "<p>plain</p>");
  });

  it("tracks the current code element from a selection", () => {
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.textContent = "const x = 1";
    pre.append(code);
    document.body.append(pre);
    const range = document.createRange();
    range.selectNodeContents(code);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    assert.equal(currentCodeElement(), code);
    window.getSelection()?.removeAllRanges();
    assert.equal(currentCodeElement(), null);
    pre.remove();
  });
});

describe("code highlight failure path", () => {
  it("returns null when the grammar throws", async () => {
    const Prism = (await import("prismjs")).default;
    const spy = vi.spyOn(Prism, "highlight").mockImplementation(() => {
      throw new Error("bad grammar");
    });
    const { highlight: run } = await import("../src/board/code-highlight");
    assert.equal(run("x", "typescript"), null);
    spy.mockRestore();
  });
});

describe("code highlighter cold paths", () => {
  it("escapes before loading and loads when subscribed eagerly", async () => {
    vi.resetModules();
    const cold = await import("../src/board/code");
    assert.equal(cold.highlightCode("<x>", "typescript"), "&lt;x&gt;");
    let notified = false;
    cold.subscribeCodeHighlighter(() => {
      notified = true;
    }, true);
    await cold.loadCodeHighlighter();
    assert.equal(notified, true);
    assert.match(cold.highlightCode("const x", "typescript"), /token/);
  });

  it("handles pre blocks with no direct code child and auto language", async () => {
    const { highlightRichHtml: renderRich } = await import("../src/board/code");
    assert.equal(renderRich("<pre>plain</pre>"), "<pre>plain</pre>");
    assert.match(
      renderRich("<pre><code>const x = 1</code></pre>"),
      /language-javascript/,
    );
  });
});
