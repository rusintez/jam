// @vitest-environment jsdom
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  artifactEntryIsMarkdown,
  artifactExportFilename,
  artifactExportOptions,
  artifactHtmlToMarkdown,
  artifactRawUrl,
  artifactWordHtml,
  extractDeckSlides,
  extractDocumentSections,
} from "../src/shell/engine/share-artifact";
import { artifactExportPdf } from "../src/shell/engine/share-pdf";

describe("artifact share formats", () => {
  it("chooses formats by artifact kind", () => {
    assert.deepEqual(
      artifactExportOptions("deck").map(option => option.format),
      ["pptx", "pdf", "html"],
    );
    assert.deepEqual(
      artifactExportOptions("site").map(option => option.format),
      ["html"],
    );
    assert.deepEqual(
      artifactExportOptions("doc").map(option => option.format),
      ["word", "pdf", "markdown"],
    );
    assert.equal(artifactExportOptions("deck")[0]?.label, "PowerPoint");
    assert.equal(artifactExportOptions("deck")[0]?.badge, "PPT");
  });

  it("builds filenames and raw preview URLs", () => {
    assert.equal(
      artifactExportFilename("Launch Deck", "pptx"),
      "launch-deck.pptx",
    );
    assert.equal(
      artifactRawUrl("https://preview.example/p/a/v/index.html"),
      "https://preview.example/p/a/v/index.html?raw=1",
    );
    assert.equal(artifactEntryIsMarkdown("index.md"), true);
    assert.equal(artifactEntryIsMarkdown("index.html"), false);
  });
});

describe("artifact export content extraction", () => {
  const deckHtml = `<!doctype html><html><body>
    <section><h1>Intro</h1><p>Context</p><ul><li>Point one</li><li>Point two</li></ul></section>
    <section><h2>Next</h2><p>Conclusion</p></section>
  </body></html>`;

  it("extracts deck slides with page breaks", () => {
    const slides = extractDeckSlides(deckHtml);
    assert.equal(slides.length, 2);
    assert.equal(slides[0]?.heading, "Intro");
    assert.deepEqual(slides[0]?.lines, ["Context", "Point one", "Point two"]);
    assert.equal(slides[0]?.pageBreak, false);
    assert.equal(slides[1]?.heading, "Next");
    assert.equal(slides[1]?.pageBreak, true);
  });

  it("extracts document sections, Word HTML, Markdown, and PDF", () => {
    const html = `<!doctype html><html><body><style>.x{color:red}</style><h1>Spec</h1><p>First <strong>bold</strong>.</p><ul><li>Item</li></ul><script>alert(1)</script></body></html>`;
    const sections = extractDocumentSections(html);
    assert.equal(sections[0]?.heading, "Spec");
    assert.deepEqual(sections[0]?.lines, ["First bold.", "Item"]);
    const word = artifactWordHtml("Spec", html);
    assert.ok(word.includes("<h1>Spec</h1>"));
    assert.ok(word.includes("<strong>bold</strong>"));
    assert.equal(word.includes("alert(1)"), false);
    const markdown = artifactHtmlToMarkdown(html);
    assert.ok(markdown.includes("# Spec"));
    assert.match(markdown, /^- +Item$/m);
    const pdf = new TextDecoder().decode(artifactExportPdf("Spec", sections));
    assert.ok(pdf.startsWith("%PDF-1.4"));
    assert.ok(pdf.includes("(Spec) Tj"));
    assert.ok(pdf.trimEnd().endsWith("%%EOF"));
  });
});
