import { currentCodeElement } from "../code";

export type IInsertedCodeBlock = {
  code: HTMLElement;
  editor: Element | null;
};

export const insertCodeBlock = (): IInsertedCodeBlock | null => {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const text = selection.toString();
  range.deleteContents();
  const pre = document.createElement("pre");
  const code = document.createElement("code");
  code.className = "language-auto";
  code.textContent = text;
  pre.appendChild(code);
  const after = document.createElement("p");
  after.appendChild(document.createElement("br"));
  const fragment = document.createDocumentFragment();
  fragment.append(pre, after);
  range.insertNode(fragment);
  const caret = document.createRange();
  caret.selectNodeContents(code);
  caret.collapse(false);
  selection.removeAllRanges();
  selection.addRange(caret);
  return { code, editor: code.closest(".board-editor") };
};

export const notifyCodeEditor = (editor: Element | null) => {
  if (editor) editor.dispatchEvent(new Event("input", { bubbles: true }));
};

export const applyCodeLanguageToCurrent = (language: string) => {
  const code = currentCodeElement();
  if (!code) return false;
  code.className = `language-${language}`;
  const editor = code.closest(".board-editor");
  if (editor) editor.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
};
