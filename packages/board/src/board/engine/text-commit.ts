import {
  MIN_SIZE,
  FONT_SIZES,
  fontSizeOf,
  type BoardDoc,
  type BoardObject,
  type Point,
  type Size,
} from "../model";
import { codeBlockHeight, countCodeLines, readCodeText } from "../code-text";
import { measureTextHeight, measureTextWidth } from "../rich-text";
import { hasFormatting, sanitizeHtml } from "../rich-text/sanitize";
import { stickyHeightForText } from "../sticky-size";
import { snapUp } from "./geometry";

type ITextState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
};

export type ITextCommitInput = {
  text: string;
  html: string;
  height?: number;
  markdown?: string;
};

export type ITextCommitResult =
  | { kind: "missing" }
  | { kind: "remove" }
  | { kind: "unchanged" }
  | { kind: "update"; object: BoardObject; size?: Size };

const normalizeText = (text: string) =>
  text.replace(/\u00a0/g, " ").replace(/\u200b/g, "");

const codeOnlyHeight = (rich: string | undefined) => {
  if (!rich) return null;
  const template = document.createElement("template");
  template.innerHTML = rich;
  const only = template.content.children[0];
  if (template.content.children.length !== 1 || only?.tagName !== "PRE") {
    return null;
  }
  const code = only.querySelector("code");
  return code ? codeBlockHeight(countCodeLines(readCodeText(code))) : null;
};

const autoTextSize = (
  object: BoardObject,
  rich: string | undefined,
  normalized: string,
) => {
  const size = FONT_SIZES[fontSizeOf(object)].px;
  const width = measureTextWidth(rich, normalized, size);
  const height = measureTextHeight(rich, normalized, width, size);
  return {
    width: Math.max(40, snapUp(width)),
    height: Math.max(24, snapUp(height)),
  };
};

const textSize = (
  current: Size,
  height: number,
  hasCode: boolean,
  onlyHeight: number | null,
) => ({
  ...current,
  height: Math.max(
    MIN_SIZE.text.height,
    onlyHeight ?? (hasCode ? Math.ceil(height) : snapUp(height)),
  ),
});

const nextTextSize = (
  object: BoardObject,
  current: Size,
  rich: string | undefined,
  normalized: string,
  height: number,
  onlyHeight: number | null,
  hasCode: boolean,
) => {
  if (object.autoWidth && hasCode) {
    return {
      width: snapUp(420),
      height: Math.max(MIN_SIZE.text.height, onlyHeight ?? snapUp(height)),
    };
  }
  if (object.autoWidth) return autoTextSize(object, rich, normalized);
  return textSize(current, height, hasCode, onlyHeight);
};

const stickySize = (
  object: BoardObject,
  current: Size,
  rich: string | undefined,
  normalized: string,
) => ({
  ...current,
  height: stickyHeightForText(
    rich,
    normalized,
    current.width,
    FONT_SIZES[fontSizeOf(object)].px,
    measureTextHeight,
  ),
});

const nextSizeFor = (
  object: BoardObject,
  current: Size | undefined,
  rich: string | undefined,
  normalized: string,
  height: number | undefined,
  onlyHeight: number | null,
  hasCode: boolean,
) => {
  if (!height || !current) return current;
  if (object.kind === "text") {
    return nextTextSize(
      object,
      current,
      rich,
      normalized,
      height,
      onlyHeight,
      hasCode,
    );
  }
  if (object.kind === "sticky") {
    return stickySize(object, current, rich, normalized);
  }
  return current;
};

const sizeChanged = (current: Size | undefined, next: Size | undefined) =>
  Boolean(
    current &&
    next &&
    (Math.abs(next.width - current.width) > 0.5 ||
      Math.abs(next.height - current.height) > 0.5),
  );

export const stickyHeightForObject = (
  object: BoardObject,
  size: Size,
  text: string,
  html: string,
) => {
  const normalized = normalizeText(text);
  const sanitized = sanitizeHtml(html);
  const rich = hasFormatting(sanitized) ? sanitized : undefined;
  return stickyHeightForText(
    rich,
    normalized,
    size.width,
    FONT_SIZES[fontSizeOf(object)].px,
    measureTextHeight,
  );
};

const isCodeHtml = (html: string | undefined) =>
  Boolean(html) && /<pre[\s>]/i.test(html!);

const isRemovedText = (
  object: BoardObject,
  normalized: string,
  sanitized: string,
) => object.kind === "text" && !normalized.trim() && !hasFormatting(sanitized);

const nextObjectFor = (
  object: BoardObject,
  input: ITextCommitInput,
  normalized: string,
  rich: string | undefined,
  hasCode: boolean,
): BoardObject => {
  const base: BoardObject = {
    ...object,
    text: normalized,
    html: rich,
    ...(input.markdown === undefined ? {} : { markdown: input.markdown }),
  };
  return object.kind === "text" && object.autoWidth && hasCode
    ? { ...base, autoWidth: false }
    : base;
};

export const computeTextCommit = (
  state: ITextState,
  id: string,
  input: ITextCommitInput,
): ITextCommitResult => {
  const object = state.doc.objects[id];
  if (!object) return { kind: "missing" };
  const normalized = normalizeText(input.text);
  const sanitized = sanitizeHtml(input.html);
  if (isRemovedText(object, normalized, sanitized)) return { kind: "remove" };
  const rich = hasFormatting(sanitized) ? sanitized : undefined;
  const hasCode = isCodeHtml(rich);
  const nextObject = nextObjectFor(object, input, normalized, rich, hasCode);
  const current = state.doc.sizes[id];
  const nextSize = nextSizeFor(
    object,
    current,
    rich,
    normalized,
    input.height,
    codeOnlyHeight(rich),
    hasCode,
  );
  const changed =
    normalized !== object.text ||
    rich !== object.html ||
    nextObject.autoWidth !== object.autoWidth ||
    sizeChanged(current, nextSize);
  return changed
    ? { kind: "update", object: nextObject, size: nextSize }
    : { kind: "unchanged" };
};
