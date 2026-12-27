import type { IMentionKind, IMentionPart } from "@uikit/shell-api/contracts";
import {
  encodeMentionToken,
  parseComposerValue,
  serializeComposerSegments,
  type IComposerSegment,
} from "../../engine/composer-mentions";
import { mentionPartOf, type IMentionTarget } from "../../engine/mentions";
import { mentionChipMarkup } from "./MentionChip";

export const CHIP_CLASS = "shell-mention-chip";

export type IComposerToken = { node: Text; atIndex: number; query: string };

export const partFromChipElement = (el: HTMLElement): IMentionPart | null => {
  const { kind, id, label } = el.dataset;
  if (!kind || !id || !label) return null;
  return { type: "mention", kind: kind as IMentionKind, id, label };
};

const pushSegmentText = (segments: IComposerSegment[], text: string) => {
  if (!text) return;
  const last = segments[segments.length - 1];
  if (last && last.type === "text") last.text += text;
  else segments.push({ type: "text", text });
};

const elementSegment = (el: HTMLElement): IComposerSegment | null => {
  if (el.classList.contains(CHIP_CLASS)) {
    const part = partFromChipElement(el);
    return part ? { type: "mention", part } : null;
  }
  if (el.tagName === "BR") return { type: "text", text: "\n" };
  return { type: "text", text: el.textContent ?? "" };
};

export const composerSegmentsFromDom = (
  root: HTMLElement,
): IComposerSegment[] => {
  const segments: IComposerSegment[] = [];
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      pushSegmentText(segments, node.textContent ?? "");
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const segment = elementSegment(node as HTMLElement);
    if (!segment) continue;
    if (segment.type === "text") pushSegmentText(segments, segment.text);
    else segments.push(segment);
  }
  return segments;
};

const createChipElement = (part: IMentionPart): HTMLSpanElement => {
  const chip = document.createElement("span");
  chip.className = CHIP_CLASS;
  chip.contentEditable = "false";
  chip.dataset.kind = part.kind;
  chip.dataset.id = part.id;
  chip.dataset.label = part.label;
  chip.innerHTML = mentionChipMarkup(part.kind, part.label);
  return chip;
};

export const renderComposerValue = (root: HTMLElement, value: string) => {
  root.replaceChildren();
  for (const segment of parseComposerValue(value)) {
    root.appendChild(
      segment.type === "text"
        ? document.createTextNode(segment.text)
        : createChipElement(segment.part),
    );
  }
};

export const placeComposerCaretAtEnd = (root: HTMLElement) => {
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
};

const currentRange = (): Range | null => {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  return sel.getRangeAt(0);
};

const collapsedRange = (): Range | null => {
  const range = currentRange();
  return range && range.collapsed ? range : null;
};

export const tokenAtCaret = (root: HTMLElement): IComposerToken | null => {
  const range = collapsedRange();
  if (!range) return null;
  const node = range.startContainer;
  if (node.nodeType !== Node.TEXT_NODE || !root.contains(node)) return null;
  const before = (node.textContent ?? "").slice(0, range.startOffset);
  const match = before.match(/(?:^|\s)@([^@\n]{0,60})$/);
  if (!match) return null;
  const query = match[1] ?? "";
  return {
    node: node as Text,
    atIndex: before.length - query.length - 1,
    query,
  };
};

const needsSpacer = (after: string) =>
  !after.startsWith(" ") && !after.startsWith("\u00a0");

export const insertMentionChipAtToken = (
  token: IComposerToken,
  target: IMentionTarget,
) => {
  const sel = window.getSelection();
  const range = currentRange();
  if (!sel || !range) return;
  const node = token.node;
  const text = node.textContent ?? "";
  const end = range.startContainer === node ? range.startOffset : text.length;
  const before = text.slice(0, token.atIndex);
  const after = text.slice(end);
  const frag = document.createDocumentFragment();
  if (before) frag.appendChild(document.createTextNode(before));
  frag.appendChild(createChipElement(mentionPartOf(target)));
  if (needsSpacer(after)) frag.appendChild(document.createTextNode(" "));
  const tail = document.createTextNode(after);
  frag.appendChild(tail);
  node.parentNode?.replaceChild(frag, node);
  const caret = document.createRange();
  caret.setStart(tail, 0);
  caret.collapse(true);
  sel.removeAllRanges();
  sel.addRange(caret);
};

export const insertTextAtSelection = (
  root: HTMLElement,
  text: string,
): boolean => {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer)) return false;
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  const caret = document.createRange();
  caret.setStart(node, text.length);
  caret.collapse(true);
  sel.removeAllRanges();
  sel.addRange(caret);
  return true;
};

export const isChipNode = (node: Node | null): node is HTMLElement =>
  Boolean(
    node &&
    node.nodeType === Node.ELEMENT_NODE &&
    (node as HTMLElement).classList.contains(CHIP_CLASS),
  );

const isFillerNode = (node: Node | null) =>
  Boolean(
    node &&
    ((node.nodeType === Node.TEXT_NODE && (node.textContent ?? "") === "") ||
      (node.nodeType === Node.ELEMENT_NODE &&
        (node as HTMLElement).tagName === "BR")),
  );

const removeChipFromRootChildren = (
  root: HTMLElement,
  start: number,
  dir: number,
): boolean => {
  let index = start;
  while (index >= 0 && index < root.childNodes.length) {
    const child = root.childNodes[index] ?? null;
    if (isChipNode(child)) {
      child.remove();
      return true;
    }
    if (!isFillerNode(child)) return false;
    index += dir;
  }
  return false;
};

const removeChipBesideTextNode = (
  node: Node,
  offset: number,
  back: boolean,
): boolean => {
  const sibling = back ? node.previousSibling : node.nextSibling;
  const textLength = (node.textContent ?? "").length;
  const atEdge = back ? offset === 0 : offset === textLength;
  if (!atEdge || !isChipNode(sibling)) return false;
  sibling.remove();
  return true;
};

export const removeChipNearCaret = (
  root: HTMLElement,
  key: string,
): boolean => {
  const range = collapsedRange();
  if (!range) return false;
  const back = key === "Backspace";
  if (range.startContainer === root) {
    const start = range.startOffset + (back ? -1 : 0);
    return removeChipFromRootChildren(root, start, back ? -1 : 1);
  }
  const node = range.startContainer;
  if (node.nodeType !== Node.TEXT_NODE) return false;
  return removeChipBesideTextNode(node, range.startOffset, back);
};

export const collapseComposerIfEmpty = (root: HTMLElement) => {
  if (root.querySelector(`.${CHIP_CLASS}`)) return;
  if ((root.textContent ?? "") !== "") return;
  if (root.childNodes.length > 0) root.replaceChildren();
};

const nodeValueLength = (node: Node): number => {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").length;
  if (isChipNode(node)) {
    const part = partFromChipElement(node);
    return part
      ? encodeMentionToken(part).length
      : (node.textContent ?? "").length;
  }
  return (node.textContent ?? "").length;
};

const rootOffsetAt = (root: HTMLElement, index: number) => {
  let total = 0;
  const limit = Math.min(index, root.childNodes.length);
  for (let cursor = 0; cursor < limit; cursor += 1) {
    const node = root.childNodes[cursor];
    if (node) total += nodeValueLength(node);
  }
  return total;
};

const offsetWithin = (
  root: HTMLElement,
  container: Node,
  offset: number,
): number | null => {
  if (container === root) return rootOffsetAt(root, offset);
  let total = 0;
  for (const node of Array.from(root.childNodes)) {
    if (node === container) {
      return node.nodeType === Node.TEXT_NODE
        ? total + Math.min(offset, (node.textContent ?? "").length)
        : total;
    }
    if (node.contains(container)) {
      const inner = offsetWithin(node as HTMLElement, container, offset);
      return inner === null ? null : total + inner;
    }
    total += nodeValueLength(node);
  }
  return null;
};

/** Selection offsets in composer-value space, for speech insertion. */
export const composerSelectionOffsets = (
  root: HTMLElement,
): { start: number; end: number } => {
  const total = serializeComposerSegments(composerSegmentsFromDom(root)).length;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return { start: total, end: total };
  const range = sel.getRangeAt(0);
  const start = offsetWithin(root, range.startContainer, range.startOffset);
  const end = offsetWithin(root, range.endContainer, range.endOffset);
  return {
    start: start ?? total,
    end: end ?? start ?? total,
  };
};
