import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import { applyMarkdownCommand } from "../src/board/selection/markdown-edit-actions";
import { MarkdownFormattingControls } from "../src/board/selection/markdown-formatting-controls";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const textarea = (value = "") => {
  const element = document.createElement("textarea");
  element.className = "board-editor--markdown";
  element.value = value;
  document.body.append(element);
  return element;
};

describe("markdown editing commands", () => {
  it("wraps bold, italic, and inline code", () => {
    const editor = textarea("hello");
    editor.setSelectionRange(0, 5);
    applyMarkdownCommand("bold", editor);
    assert.equal(editor.value, "**hello**");
    editor.value = "hello";
    editor.setSelectionRange(0, 5);
    applyMarkdownCommand("italic", editor);
    assert.equal(editor.value, "*hello*");
    editor.value = "hello";
    editor.setSelectionRange(0, 5);
    applyMarkdownCommand("code", editor);
    assert.equal(editor.value, "`hello`");
    editor.remove();
  });

  it("inserts placeholders and selects them when empty", () => {
    const editor = textarea("");
    applyMarkdownCommand("bold", editor);
    assert.equal(editor.value, "**bold**");
    editor.value = "";
    applyMarkdownCommand("link", editor);
    assert.equal(editor.value, "[text](https://)");
    assert.equal(
      editor.value.slice(editor.selectionStart, editor.selectionEnd),
      "https://",
    );
    editor.remove();
  });

  it("prefixes single and multiline list selections", () => {
    const editor = textarea("one\ntwo");
    editor.setSelectionRange(0, editor.value.length);
    applyMarkdownCommand("bullet", editor);
    assert.equal(editor.value, "- one\n- two");
    editor.value = "one\ntwo";
    editor.setSelectionRange(0, editor.value.length);
    applyMarkdownCommand("ordered", editor);
    assert.equal(editor.value, "1. one\n2. two");
    editor.remove();
  });

  it("no-ops when no markdown editor exists", () => {
    assert.doesNotThrow(() => applyMarkdownCommand("bold", null));
  });
});

describe("markdown formatting controls", () => {
  it("renders buttons and applies commands without stealing focus", async () => {
    const editor = textarea("hi");
    editor.focus();
    editor.setSelectionRange(0, 2);
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<MarkdownFormattingControls />));
    assert.equal(
      host.querySelector('[aria-label="Markdown bulleted list"]'),
      null,
    );
    assert.equal(
      host.querySelector('[aria-label="Markdown numbered list"]'),
      null,
    );
    const bold = host.querySelector('[aria-label="Markdown bold"]')!;
    await act(async () => {
      bold.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, cancelable: true }),
      );
    });
    assert.equal(editor.value, "**hi**");
    assert.equal(document.activeElement, editor);
    await act(async () => root.unmount());
    host.remove();
    editor.remove();
  });
});
