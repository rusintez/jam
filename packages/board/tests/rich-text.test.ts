import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  hasFormatting,
  measureTextHeight,
  measureTextWidth,
  sanitizeHtml,
} from "../src/board/rich-text";

describe("rich text", () => {
  it("drops scripts and event attributes", () => {
    const html = sanitizeHtml(
      '<b onclick="alert(1)">Hello</b><script>bad()</script>',
    );
    assert.equal(html, "<b>Hello</b>");
  });

  it("keeps safe links and strips unsafe ones", () => {
    const safe = sanitizeHtml('<a href="https://example.com">ok</a>');
    assert.match(safe, /href="https:\/\/example.com"/);
    const unsafe = sanitizeHtml('<a href="javascript:alert(1)">no</a>');
    assert.doesNotMatch(unsafe, /href=/);
  });

  it("drops embedded frames but keeps SVG data images", () => {
    assert.equal(sanitizeHtml('<iframe src="https://x.dev"></iframe>'), "");
    assert.match(
      sanitizeHtml(
        '<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+">',
      ),
      /data:image\/svg\+xml/,
    );
  });

  it("rejects remote image sources in rich text", () => {
    assert.equal(sanitizeHtml('<img src="https://example.com/a.png">'), "");
    assert.match(
      sanitizeHtml('<img src="/api/assets/doc-1/asset-1" alt="x">'),
      /\/api\/assets\/doc-1\/asset-1/,
    );
  });

  it("detects real formatting but not plain text", () => {
    assert.equal(hasFormatting("Hello"), false);
    assert.equal(hasFormatting("<strong>Hello</strong>"), true);
  });

  it("returns a measurable minimum height", () => {
    assert.ok(measureTextHeight(undefined, "Hello", 100, 16) >= 24);
  });
});

describe("rich text idempotence", () => {
  it("does not mutate allowed content on repeat", () => {
    const once = sanitizeHtml(
      '<b>Hello</b><a href="https://example.com">link</a><img src="/api/assets/d/a" data-icon="true">',
    );
    assert.equal(sanitizeHtml(once), once);
  });
});

describe("rich text icon marker", () => {
  it("preserves the true marker on safe images", () => {
    assert.match(
      sanitizeHtml('<img src="/api/assets/doc-1/asset-1" data-icon="true">'),
      /data-icon="true"/,
    );
  });

  it("does not rescue a disallowed source", () => {
    assert.equal(
      sanitizeHtml('<img src="https://example.com/a.png" data-icon="true">'),
      "",
    );
  });

  it("only keeps the exact true value", () => {
    assert.doesNotMatch(
      sanitizeHtml('<img src="/api/assets/doc-1/asset-1" data-icon="false">'),
      /data-icon/,
    );
  });
});

describe("rich text measurement", () => {
  it("clamps text width to a usable minimum", () => {
    assert.ok(measureTextWidth(undefined, "Hello", 16) >= 40);
  });
});

describe("rich text code language", () => {
  it("normalizes a code block language class", () => {
    assert.match(
      sanitizeHtml('<pre><code class="language-TS">const x = 1;</code></pre>'),
      /class="language-ts"/,
    );
  });
});

describe("rich text pre blocks", () => {
  it("combines multiple direct code children", () => {
    const html = sanitizeHtml(
      "<pre><code>first</code><code>second</code></pre>",
    );
    assert.match(html, /first/);
    assert.match(html, /second/);
    assert.equal((html.match(/<code/g) ?? []).length, 1);
  });
});
