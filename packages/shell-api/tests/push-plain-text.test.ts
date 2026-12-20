import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  markdownToPlainText,
  plainNotificationText,
  sanitizePushPayload,
} from "../src/push/plain-text";

describe("push notification plain text", () => {
  it("strips headings, emphasis, links, quotes, and lists", () => {
    const markdown = [
      "# Release notes",
      "",
      "This is **bold**, *italic*, ~~strike~~, and `code`.",
      "",
      "- [Docs](https://example.com)",
      "- ![Screenshot](shot.png)",
      "",
      "> Quoted line",
    ].join("\n");
    assert.equal(
      markdownToPlainText(markdown),
      "Release notes This is bold, italic, strike, and code. Docs Screenshot Quoted line",
    );
  });

  it("strips fenced code and tables", () => {
    const markdown = [
      "```ts",
      "const x = 1;",
      "```",
      "",
      "| Name | Value |",
      "| --- | --- |",
      "| A | 1 |",
    ].join("\n");
    assert.equal(markdownToPlainText(markdown), "const x = 1; Name Value A 1");
  });

  it("strips html, autolinks, and task markers and truncates plain output", () => {
    assert.equal(
      markdownToPlainText(
        "<script>alert(1)</script> <https://example.com>\n- [x] done",
      ),
      "alert(1) https://example.com done",
    );
    assert.equal(plainNotificationText("**abcdef**", 4), "abc…");
  });
});

describe("push payload sanitization", () => {
  it("sanitizes push title and body while preserving routing fields", () => {
    const payload = sanitizePushPayload({
      title: "## Release **notes**",
      body: "# Changes\n- **Fixed** [login](https://example.com)",
      url: "/a/ws-1/inbox",
      tag: "thread:t1",
    });
    assert.deepEqual(payload, {
      title: "Release notes",
      body: "Changes Fixed login",
      url: "/a/ws-1/inbox",
      tag: "thread:t1",
    });
  });
});
