import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { measureTextHeight, measureTextWidth } from "../src/board/rich-text";
import { hasFormatting, sanitizeHtml } from "../src/board/rich-text/sanitize";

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

describe("rich text sanitizer branches", () => {
  it("unwraps unknown elements and drops non-element nodes", () => {
    assert.equal(sanitizeHtml("a<!-- comment --><span>b</span>"), "ab");
  });

  it("keeps mailto links and drops relative hrefs", () => {
    assert.match(
      sanitizeHtml('<a href="mailto:a@b.dev">mail</a>'),
      /href="mailto:a@b.dev"/,
    );
    assert.equal(sanitizeHtml('<a href="/local">local</a>'), "<a>local</a>");
  });

  it("keeps base64 raster and safe asset images with alt text", () => {
    const png = sanitizeHtml(
      '<img src="data:image/png;base64,AAAA" alt="dot">',
    );
    assert.match(png, /alt="dot"/);
    assert.match(png, /loading="lazy"/);
    assert.equal(sanitizeHtml('<img src="/api/assets/a/b/c">'), "");
  });

  it("keeps a language class on inline code", () => {
    assert.match(
      sanitizeHtml('<code class="language-JS">x</code>'),
      /class="language-js"/,
    );
  });

  it("measures formatted text and strips tags", () => {
    assert.ok(measureTextHeight("<b>Hello</b>", "Hello", 100, 16) >= 24);
    assert.ok(measureTextWidth("<b>Hello</b>", "Hello", 16) >= 40);
  });
});

describe("rich text nested and non-DOM branches", () => {
  it("finds formatting nested inside unknown wrappers", () => {
    assert.equal(hasFormatting("<span><b>deep</b></span>"), true);
    assert.equal(hasFormatting("<span><i>deep</i></span>"), true);
    assert.equal(hasFormatting("<span>plain</span>"), false);
  });
});

describe("rich text input sanitizer", () => {
  it("drops non-checkbox inputs but keeps task checkboxes", () => {
    assert.equal(sanitizeHtml('<input type="text" value="x">'), "");
    assert.match(
      sanitizeHtml('<input type="checkbox" checked>'),
      /type="checkbox"/,
    );
  });
});
