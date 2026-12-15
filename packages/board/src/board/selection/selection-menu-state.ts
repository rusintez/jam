import {
  COLORS,
  TEXT_COLORS,
  alignOf,
  canChangeFontSize,
  colorPaletteForObjects,
  fontSizeOf,
  type BoardObject,
  type ColorId,
  type ColorPalette,
  type FontSize,
  type TextAlign,
  type TextColorId,
} from "../model";

export type IActiveColorSpec = {
  fill: string;
  border?: string;
};

export type ISelectionMenuState = {
  palette: ColorPalette | null;
  activeColor: ColorId | TextColorId | null;
  colorMixed: boolean;
  colorSpec: IActiveColorSpec | null;
  colorLabel: string;
  activeAlign: TextAlign | null;
  sizeable: boolean;
  activeFont: FontSize | null;
  hasObjectStyle: boolean;
};

type IColorState = Pick<
  ISelectionMenuState,
  "palette" | "activeColor" | "colorMixed" | "colorSpec" | "colorLabel"
>;

type IFontState = Pick<ISelectionMenuState, "sizeable" | "activeFont">;

const colorOf = (object: BoardObject): ColorId | TextColorId | null =>
  object.kind === "text" ? (object.textColor ?? null) : (object.color ?? null);

const colorSpecOf = (
  palette: ColorPalette | null,
  active: ColorId | TextColorId | null,
): IActiveColorSpec | null => {
  if (!palette || !active) return null;
  if (palette === "text") {
    return { fill: TEXT_COLORS[active as TextColorId].ink, border: undefined };
  }
  return COLORS[active as ColorId];
};

const colorLabelOf = (palette: ColorPalette | null) => {
  if (palette === "text") return "Text color";
  if (palette === "sticker") return "Sticker color";
  return "Fill color";
};

const colorStateOf = (objects: BoardObject[]): IColorState => {
  const palette = colorPaletteForObjects(objects);
  const values = objects.map(colorOf);
  const first = values[0] ?? null;
  const active =
    first !== null && values.every(value => value === first) ? first : null;
  const mixed = active === null && values.some(value => value !== values[0]);
  return {
    palette,
    activeColor: active,
    colorMixed: mixed,
    colorSpec: colorSpecOf(palette, active),
    colorLabel: colorLabelOf(palette),
  };
};

const fontStateOf = (objects: BoardObject[]): IFontState => {
  const sizeable = objects.every(canChangeFontSize);
  if (!sizeable || !objects.length) return { sizeable, activeFont: null };
  const first = fontSizeOf(objects[0]);
  const activeFont = objects.every(object => fontSizeOf(object) === first)
    ? first
    : null;
  return { sizeable, activeFont };
};

const commonAlignOf = (objects: BoardObject[]): TextAlign | null => {
  const first = objects[0] ? alignOf(objects[0]) : null;
  return first && objects.every(object => alignOf(object) === first)
    ? first
    : null;
};

export const menuStateOf = (objects: BoardObject[]): ISelectionMenuState => ({
  ...colorStateOf(objects),
  ...fontStateOf(objects),
  activeAlign: commonAlignOf(objects),
  hasObjectStyle: objects.some(
    object => object.kind !== "image" && object.kind !== "section",
  ),
});
