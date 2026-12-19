import {
  zProjectColor,
  zProjectGlyph,
  type IProjectColor,
  type IProjectGlyph,
} from "../contracts";

export const DEFAULT_PROJECT_GLYPH: IProjectGlyph = "folder";
export const DEFAULT_PROJECT_COLOR: IProjectColor = "gray";

export const parseProjectGlyph = (value: unknown): IProjectGlyph =>
  zProjectGlyph.safeParse(value).success
    ? (value as IProjectGlyph)
    : DEFAULT_PROJECT_GLYPH;

export const parseProjectColor = (value: unknown): IProjectColor =>
  zProjectColor.safeParse(value).success
    ? (value as IProjectColor)
    : DEFAULT_PROJECT_COLOR;
