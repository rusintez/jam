import { FONT_SIZES, fontSizeOf, type BoardDoc } from "../model";
import { markdownToHtml, markdownToText } from "../markdown";
import { measureTextHeight, measureTextWidth } from "../rich-text";
import { hasFormatting, sanitizeHtml } from "../rich-text/sanitize";
import { stickyHeightForText } from "../sticky-size";
import { snapUp } from "./geometry";

type ITextState = { doc: BoardDoc };

const normalized = (text: string) =>
  text.replace(/\u00a0/g, " ").replace(/\u200b/g, "");

export const fitTextWidthDoc = (
  state: ITextState,
  id: string,
  text: string,
  html: string,
) => {
  const object = state.doc.objects[id];
  const current = state.doc.sizes[id];
  if (!object || !current || object.kind !== "text" || !object.autoWidth) {
    return null;
  }
  const clean = sanitizeHtml(html);
  const rich = hasFormatting(clean) ? clean : undefined;
  if (/<pre[\s>]/i.test(clean)) return null;
  const size = FONT_SIZES[fontSizeOf(object)].px;
  const width = measureTextWidth(rich, normalized(text), size);
  if (Math.abs(width - current.width) < 0.5) return null;
  return {
    ...state.doc,
    sizes: { ...state.doc.sizes, [id]: { ...current, width } },
  };
};

export const fitCodeHeightDoc = (
  state: ITextState,
  id: string,
  height: number,
) => {
  const object = state.doc.objects[id];
  const current = state.doc.sizes[id];
  if (!object || !current || object.kind !== "text" || object.autoWidth) {
    return null;
  }
  const nextHeight = Math.max(40, Math.ceil(height));
  if (Math.abs(nextHeight - current.height) < 0.5) return null;
  return {
    ...state.doc,
    sizes: { ...state.doc.sizes, [id]: { ...current, height: nextHeight } },
  };
};

export const codeBlockModeDoc = (state: ITextState, id: string) => {
  const object = state.doc.objects[id];
  const current = state.doc.sizes[id];
  if (!object || !current || object.kind !== "text" || !object.autoWidth) {
    return null;
  }
  return {
    ...state.doc,
    objects: {
      ...state.doc.objects,
      [id]: { ...object, autoWidth: false },
    },
    sizes: {
      ...state.doc.sizes,
      [id]: {
        width: snapUp(420),
        height: Math.max(180, current.height),
      },
    },
  };
};

export const markdownParts = (
  state: ITextState,
  id: string,
  markdown: string,
  height?: number,
) => {
  const html = markdownToHtml(markdown);
  const text = markdownToText(markdown);
  const object = state.doc.objects[id];
  const size = state.doc.sizes[id];
  const fitted =
    object?.kind === "sticky" && size
      ? stickyHeightForText(
          html,
          text,
          size.width,
          FONT_SIZES[fontSizeOf(object)].px,
          measureTextHeight,
        )
      : height;
  return { html, text, fitted };
};
