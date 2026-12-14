import {
  FONT_SIZES,
  canChangeFontSize,
  fontSizeOf,
  isShapeColor,
  isStickerColor,
  isTextColor,
  type BoardDoc,
  type BoardObject,
  type ColorId,
  type FontSize,
  type Point,
  type Size,
  type TextAlign,
  type TextColorId,
} from "../model";
import { alignOf } from "../model";
import { measureTextHeight, measureTextWidth } from "../rich-text";
import { sectionContents } from "../section";
import { snapUp } from "./geometry";

export type IStyleState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
};

const colorText = (
  object: BoardObject,
  color: ColorId | TextColorId,
): BoardObject | null =>
  isTextColor(color) && object.textColor !== color
    ? { ...object, textColor: color }
    : null;

const colorSticker = (
  object: BoardObject,
  color: ColorId | TextColorId,
): BoardObject | null =>
  isStickerColor(color) && object.color !== color ? { ...object, color } : null;

const colorShape = (
  object: BoardObject,
  color: ColorId | TextColorId,
): BoardObject | null =>
  isShapeColor(color) && object.color !== color ? { ...object, color } : null;

const colorObject = (
  object: BoardObject,
  color: ColorId | TextColorId,
): BoardObject | null => {
  if (object.kind === "text") return colorText(object, color);
  if (object.kind === "sticky") return colorSticker(object, color);
  if (object.kind === "image") return null;
  return colorShape(object, color);
};

export const colorSelection = (
  state: IStyleState,
  color: ColorId | TextColorId,
) => {
  const objects = { ...state.doc.objects };
  let changed = false;
  for (const id of state.selected) {
    const object = objects[id];
    if (!object) continue;
    const next = colorObject(object, color);
    if (!next) continue;
    objects[id] = next;
    changed = true;
  }
  return changed ? { ...state.doc, objects } : null;
};

export const alignSelection = (state: IStyleState, align: TextAlign) => {
  const objects = { ...state.doc.objects };
  let changed = false;
  for (const id of state.selected) {
    const object = objects[id];
    if (!object || alignOf(object) === align) continue;
    objects[id] = { ...object, align };
    changed = true;
  }
  return changed ? { ...state.doc, objects } : null;
};

const measureAutoText = (object: BoardObject, fontSize: FontSize) => {
  const size = FONT_SIZES[fontSize].px;
  const width = measureTextWidth(object.html, object.text, size);
  const height = measureTextHeight(object.html, object.text, width, size);
  return {
    width: Math.max(40, snapUp(width)),
    height: Math.max(24, snapUp(height)),
  };
};

const fontSizeObject = (
  object: BoardObject,
  id: string,
  fontSize: FontSize,
  sizes: Record<string, Size>,
) => {
  if (!canChangeFontSize(object) || fontSizeOf(object) === fontSize)
    return null;
  if (object.kind === "text" && object.autoWidth && sizes[id]) {
    sizes[id] = measureAutoText(object, fontSize);
  }
  return { ...object, fontSize };
};

export const fontSizeSelection = (state: IStyleState, fontSize: FontSize) => {
  const objects = { ...state.doc.objects };
  const sizes = { ...state.doc.sizes };
  let changed = false;
  for (const id of state.selected) {
    const object = objects[id];
    if (!object) continue;
    const next = fontSizeObject(object, id, fontSize, sizes);
    if (!next) continue;
    objects[id] = next;
    changed = true;
  }
  return changed ? { ...state.doc, objects, sizes } : null;
};

const visibilityIds = (state: IStyleState) => [
  ...new Set(
    state.selected.flatMap(id =>
      state.doc.objects[id]?.kind === "section"
        ? [id, ...sectionContents(id, state.doc, state.positions)]
        : [id],
    ),
  ),
];

const setFlag = (
  state: IStyleState,
  flag: "locked" | "hidden",
  value: boolean,
) => {
  if (!state.selected.length) return null;
  const objects = { ...state.doc.objects };
  let changed = false;
  for (const id of visibilityIds(state)) {
    const object = objects[id];
    if (!object || Boolean(object[flag]) === value) continue;
    objects[id] = { ...object, [flag]: value || undefined };
    changed = true;
  }
  return changed ? { ...state.doc, objects } : null;
};

export const lockedSelection = (state: IStyleState, locked: boolean) =>
  setFlag(state, "locked", locked);

export const hiddenSelection = (state: IStyleState, hidden: boolean) =>
  setFlag(state, "hidden", hidden);

export const showHiddenObjects = (state: IStyleState) => {
  const objects = { ...state.doc.objects };
  let changed = false;
  for (const [id, object] of Object.entries(objects)) {
    if (!object.hidden) continue;
    objects[id] = { ...object, hidden: undefined };
    changed = true;
  }
  return changed ? { ...state.doc, objects } : null;
};

export type { Size };
