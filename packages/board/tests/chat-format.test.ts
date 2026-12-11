import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { splitInline } from "../src/board/chat-format";

describe("chat formatting", () => {
  it("splits bold, code, and links", () => {
    assert.deepEqual(splitInline("Use **this** and `code` at https://x.dev"), [
      { kind: "text", text: "Use " },
      { kind: "bold", text: "this" },
      { kind: "text", text: " and " },
      { kind: "code", text: "code" },
      { kind: "text", text: " at " },
      { kind: "link", text: "https://x.dev" },
    ]);
  });

  it("leaves plain text intact", () => {
    assert.deepEqual(splitInline("hello"), [{ kind: "text", text: "hello" }]);
  });

  it("keeps trailing sentence punctuation outside the link", () => {
    assert.deepEqual(splitInline("See https://x.dev."), [
      { kind: "text", text: "See " },
      { kind: "link", text: "https://x.dev" },
      { kind: "text", text: "." },
    ]);
  });

  it("moves unmatched closing parentheses outside the link", () => {
    assert.deepEqual(splitInline("(https://x.dev/path)"), [
      { kind: "text", text: "(" },
      { kind: "link", text: "https://x.dev/path" },
      { kind: "text", text: ")" },
    ]);
  });

  it("preserves balanced parentheses inside URLs", () => {
    assert.deepEqual(splitInline("https://x.dev/a_(b)"), [
      { kind: "link", text: "https://x.dev/a_(b)" },
    ]);
  });

  it("does not linkify non-http protocols", () => {
    assert.deepEqual(splitInline("javascript:alert(1)"), [
      { kind: "text", text: "javascript:alert(1)" },
    ]);
  });
});
