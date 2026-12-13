import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import {
  applyLinkToSelection,
  focusEditorAtRange,
  selectedAnchor,
  unlinkAnchor,
} from "../src/board/selection/link-selection";

const anchorWithText = () => {
  const anchor = document.createElement("a");
  anchor.href = "https://example.com";
  const text = document.createTextNode("link");
  anchor.append(text);
  document.body.append(anchor);
  return { anchor, text };
};

const editorWithText = () => {
  const editor = document.createElement("div");
  editor.setAttribute("contenteditable", "true");
  const text = document.createTextNode("hello");
  editor.append(text);
  document.body.append(editor);
  return { editor, text };
};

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

afterEach(() => {
  vi.restoreAllMocks();
  window.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
});

describe("selection link helpers", () => {
  it("returns null without a window selection or anchor node", () => {
    vi.spyOn(window, "getSelection").mockReturnValueOnce(null);
    assert.equal(selectedAnchor(), null);
    window.getSelection()?.removeAllRanges();
    assert.equal(selectedAnchor(), null);
  });

  it("finds the anchor around a text selection", () => {
    const { anchor, text } = anchorWithText();
    selectText(text);
    assert.equal(selectedAnchor(), anchor);
  });

  it("finds the anchor around an element selection", () => {
    const { anchor } = anchorWithText();
    const selection = window.getSelection();
    assert.ok(selection);
    selection.removeAllRanges();
    selection.collapse(anchor, 0);
    assert.equal(selectedAnchor(), anchor);
  });

  it("returns null when the selection is outside an anchor", () => {
    const paragraph = document.createElement("p");
    const text = document.createTextNode("plain");
    paragraph.append(text);
    document.body.append(paragraph);
    selectText(text);
    assert.equal(selectedAnchor(), null);
  });

  it("selects the anchor contents and unlinks them", () => {
    const { anchor } = anchorWithText();
    const selection = window.getSelection();
    assert.ok(selection);
    const exec = vi.spyOn(document, "execCommand").mockReturnValue(true);
    unlinkAnchor(anchor, selection);
    assert.equal(exec.mock.calls.at(-1)?.[0], "unlink");
    assert.equal(selection.rangeCount, 1);
    assert.equal(selection.anchorNode, anchor);
  });

  it("focuses the editor at a range and ignores a missing range", () => {
    const { editor, text } = editorWithText();
    const focus = vi.spyOn(editor, "focus").mockImplementation(() => undefined);
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 0);
    focusEditorAtRange(range);
    assert.equal(focus.mock.calls.length, 1);
    focusEditorAtRange(null);
    assert.equal(focus.mock.calls.length, 1);
  });

  it("rejects invalid links and missing selections", () => {
    assert.equal(
      applyLinkToSelection("javascript:alert(1)", null),
      "Enter a valid web or email link.",
    );
    assert.equal(
      applyLinkToSelection("example.com", null),
      "Select text to link.",
    );
    const { text } = editorWithText();
    const range = selectText(text);
    vi.spyOn(window, "getSelection").mockReturnValueOnce(null);
    assert.equal(
      applyLinkToSelection("example.com", range),
      "Select text to link.",
    );
  });

  it("applies a valid link to the selected range", () => {
    const { editor, text } = editorWithText();
    const range = selectText(text);
    const focus = vi.spyOn(editor, "focus").mockImplementation(() => undefined);
    const exec = vi.spyOn(document, "execCommand").mockReturnValue(true);
    assert.equal(applyLinkToSelection("example.com", range), null);
    assert.equal(focus.mock.calls.length, 1);
    assert.deepEqual(exec.mock.calls.at(-1), [
      "createLink",
      false,
      "https://example.com",
    ]);
    assert.equal(window.getSelection()?.anchorNode, text);
  });
});
