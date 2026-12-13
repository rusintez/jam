import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import {
  applyCodeLanguageToCurrent,
  insertCodeBlock,
  notifyCodeEditor,
} from "../src/board/selection/code-block";

const selectText = (text: Text) => {
  const range = document.createRange();
  range.setStart(text, 0);
  range.setEnd(text, text.length);
  const selection = window.getSelection();
  assert.ok(selection);
  selection.removeAllRanges();
  selection.addRange(range);
  return range;
};

const editorWithText = (className = "board-editor") => {
  const editor = document.createElement("div");
  editor.className = className;
  editor.setAttribute("contenteditable", "true");
  const text = document.createTextNode("hello");
  editor.append(text);
  document.body.append(editor);
  return { editor, text };
};

const editorWithCode = () => {
  const editor = document.createElement("div");
  editor.className = "board-editor";
  editor.setAttribute("contenteditable", "true");
  const pre = document.createElement("pre");
  const code = document.createElement("code");
  const text = document.createTextNode("const x = 1;");
  code.append(text);
  pre.append(code);
  editor.append(pre);
  document.body.append(editor);
  return { editor, code, text };
};

afterEach(() => {
  vi.restoreAllMocks();
  window.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
});

describe("selection code block helpers", () => {
  it("returns null without a selection or range", () => {
    vi.spyOn(window, "getSelection").mockReturnValueOnce(null);
    assert.equal(insertCodeBlock(), null);
    window.getSelection()?.removeAllRanges();
    assert.equal(insertCodeBlock(), null);
  });

  it("wraps the selected text in a code block inside the editor", () => {
    const { editor, text } = editorWithText();
    selectText(text);
    const inserted = insertCodeBlock();
    assert.ok(inserted);
    assert.equal(inserted.code.textContent, "hello");
    assert.equal(inserted.code.className, "language-auto");
    assert.equal(inserted.code.parentElement?.tagName, "PRE");
    assert.equal(inserted.code.parentElement?.nextElementSibling?.tagName, "P");
    assert.equal(inserted.editor, editor);
    assert.ok(
      inserted.code.contains(window.getSelection()?.anchorNode ?? null),
    );
  });

  it("returns no editor when the code block is outside one", () => {
    const { text } = editorWithText("");
    selectText(text);
    const inserted = insertCodeBlock();
    assert.ok(inserted);
    assert.equal(inserted.editor, null);
  });

  it("notifies a code editor about input changes", () => {
    notifyCodeEditor(null);
    const target = document.createElement("div");
    let events = 0;
    target.addEventListener("input", () => {
      events += 1;
    });
    notifyCodeEditor(target);
    assert.equal(events, 1);
  });

  it("ignores a language change without a code element", () => {
    window.getSelection()?.removeAllRanges();
    assert.equal(applyCodeLanguageToCurrent("typescript"), false);
  });

  it("updates the current code language and notifies its editor", () => {
    const { editor, code, text } = editorWithCode();
    selectText(text);
    let events = 0;
    editor.addEventListener("input", () => {
      events += 1;
    });
    assert.equal(applyCodeLanguageToCurrent("typescript"), true);
    assert.equal(code.className, "language-typescript");
    assert.equal(events, 1);
  });

  it("updates code outside an editor without notifying", () => {
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    const text = document.createTextNode("plain");
    code.append(text);
    pre.append(code);
    document.body.append(pre);
    selectText(text);
    assert.equal(applyCodeLanguageToCurrent("json"), true);
    assert.equal(code.className, "language-json");
  });
});
