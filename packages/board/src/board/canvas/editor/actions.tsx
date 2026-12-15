import * as React from "react";
import { currentCodeElement } from "../../code";
import { escapeAttribute, prepareImage } from "../image";
import { editorPadding } from "./hooks";
import type { BoardApi, BoardObjectModel, EditorRef } from "./types";

export const commitText = (
  element: HTMLDivElement | null,
  id: string,
  object: BoardObjectModel,
  api: BoardApi,
  height?: number,
) => {
  const text = element?.innerText ?? object.text;
  const html = element?.innerHTML ?? "";
  api.commitText(id, text, html, height);
};

export const commitEditor = (
  ref: EditorRef,
  committed: React.RefObject<boolean>,
  id: string,
  object: BoardObjectModel,
  api: BoardApi,
) => {
  if (committed.current) return;
  committed.current = true;
  const element = ref.current;
  const height = element
    ? element.scrollHeight + editorPadding(object) * 2
    : undefined;
  element
    ?.querySelectorAll(".board-code-lines--edit")
    .forEach(gutter => gutter.remove());
  commitText(element, id, object, api, height);
};

export const handleInput = (
  event: React.FormEvent<HTMLDivElement>,
  id: string,
  object: BoardObjectModel,
  api: BoardApi,
  fitCode: (element: HTMLElement) => void,
) => {
  if (object.kind === "sticky") {
    api.fitStickyHeight(
      id,
      event.currentTarget.innerText,
      event.currentTarget.innerHTML,
    );
    return;
  }
  if (object.kind !== "text") return;
  if (event.currentTarget.querySelector("pre")) {
    if (object.autoWidth) api.setCodeBlockMode(id);
    fitCode(event.currentTarget);
    return;
  }
  if (object.autoWidth) {
    api.fitTextWidth(
      id,
      event.currentTarget.innerText,
      event.currentTarget.innerHTML,
    );
  }
};

const imageFiles = (event: React.ClipboardEvent<HTMLDivElement>) =>
  Array.from(event.clipboardData?.items ?? [])
    .filter(item => item.kind === "file" && item.type.startsWith("image/"))
    .map(item => item.getAsFile())
    .filter((file): file is File => !!file);

const insertImages = (
  event: React.ClipboardEvent<HTMLDivElement>,
  ref: EditorRef,
  files: File[],
) => {
  const selection = window.getSelection();
  const range = selection?.rangeCount
    ? selection.getRangeAt(0).cloneRange()
    : null;
  void Promise.all(files.map(prepareImage)).then(images => {
    const editor = ref.current;
    if (!editor) return;
    const valid = images.filter((image): image is string => !!image);
    if (!valid.length) return;
    editor.focus();
    if (range && selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    const html = valid
      .map(
        (src, index) =>
          `<img src="${src}" alt="${escapeAttribute(files[index]?.name ?? "Pasted image")}" />`,
      )
      .join("");
    document.execCommand("insertHTML", false, html);
    editor.dispatchEvent(new Event("input", { bubbles: true }));
  });
  event.preventDefault();
};

export const handlePaste = (
  event: React.ClipboardEvent<HTMLDivElement>,
  ref: EditorRef,
) => {
  const files = imageFiles(event);
  if (!files.length) return;
  insertImages(event, ref, files);
};

const insertCodeNewline = () => {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const newline = document.createTextNode("\n");
  range.insertNode(newline);
  const tail = document.createTextNode("\u200b");
  newline.after(tail);
  range.setStart(tail, 0);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
};

export const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
  event.stopPropagation();
  if (
    event.key === "Escape" ||
    (event.key === "Enter" && (event.metaKey || event.ctrlKey))
  ) {
    event.preventDefault();
    event.currentTarget.blur();
    return;
  }
  if (event.key === "Enter" && currentCodeElement()) {
    event.preventDefault();
    insertCodeNewline();
    event.currentTarget.dispatchEvent(new Event("input", { bubbles: true }));
  }
};
