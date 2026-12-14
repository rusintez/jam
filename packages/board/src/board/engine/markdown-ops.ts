import {
  FONT_SIZES,
  fontSizeOf,
  type BoardDoc,
  type BoardObject,
} from "../model";
import { htmlToMarkdown, markdownToHtml, markdownToText } from "../markdown";
import { measureTextHeight } from "../rich-text";
import { stickyHeightForText } from "../sticky-size";

type IMarkdownState = { doc: BoardDoc };

const fitSize = (
  doc: BoardDoc,
  id: string,
  object: BoardObject,
  html: string,
  text: string,
) => {
  const current = doc.sizes[id];
  if (object.kind !== "sticky" || !current) return doc.sizes;
  return {
    ...doc.sizes,
    [id]: {
      ...current,
      height: stickyHeightForText(
        html,
        text,
        current.width,
        FONT_SIZES[fontSizeOf(object)].px,
        measureTextHeight,
      ),
    },
  };
};

const disableMarkdown = (
  state: IMarkdownState,
  id: string,
  object: BoardObject,
): BoardDoc => {
  const { markdown: _markdown, ...rest } = object;
  const html = rest.html ?? "";
  return {
    ...state.doc,
    objects: { ...state.doc.objects, [id]: rest },
    sizes: fitSize(state.doc, id, object, html, rest.text),
  };
};

const enableMarkdown = (
  state: IMarkdownState,
  id: string,
  object: BoardObject,
): BoardDoc => {
  const markdown =
    object.markdown ?? htmlToMarkdown(object.html ?? object.text);
  const html = markdownToHtml(markdown);
  const text = markdownToText(markdown);
  return {
    ...state.doc,
    objects: {
      ...state.doc.objects,
      [id]: { ...object, markdown, html: html || undefined, text },
    },
    sizes: fitSize(state.doc, id, object, html, text),
  };
};

export const markdownModeDoc = (
  state: IMarkdownState,
  id: string,
  enabled: boolean,
) => {
  const object = state.doc.objects[id];
  if (!object || (object.kind !== "sticky" && object.kind !== "text")) {
    return null;
  }
  return enabled
    ? enableMarkdown(state, id, object)
    : disableMarkdown(state, id, object);
};
