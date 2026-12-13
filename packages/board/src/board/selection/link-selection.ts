import { normalizeLinkUrl } from "../link-url";

export const selectedAnchor = (): HTMLAnchorElement | null => {
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  if (!node) return null;
  const element =
    node.nodeType === Node.TEXT_NODE
      ? node.parentElement
      : (node as HTMLElement);
  return element?.closest("a") ?? null;
};

export const unlinkAnchor = (
  anchor: HTMLAnchorElement,
  selection: Selection,
) => {
  const range = document.createRange();
  range.selectNodeContents(anchor);
  selection.removeAllRanges();
  selection.addRange(range);
  document.execCommand("unlink");
};

const editorAtRange = (range: Range) =>
  range.startContainer.parentElement?.closest<HTMLElement>(
    "[contenteditable='true']",
  ) ?? null;

export const focusEditorAtRange = (range: Range | null) => {
  if (!range) return;
  editorAtRange(range)?.focus();
};

export const applyLinkToSelection = (
  value: string,
  range: Range | null,
): string | null => {
  const url = normalizeLinkUrl(value);
  if (!url) return "Enter a valid web or email link.";
  const selection = window.getSelection();
  if (!range || !selection) return "Select text to link.";
  editorAtRange(range)?.focus();
  selection.removeAllRanges();
  selection.addRange(range);
  document.execCommand("createLink", false, url);
  return null;
};
