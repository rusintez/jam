import type {
  BoardObject,
  Connector,
  ConnectorStyle,
  FontSize,
  StickerColorId,
  ShapeColorId,
  TextAlign,
} from "./types";
import { DEFAULT_CONNECTOR_STYLE, FONT_SIZES } from "./types";
import {
  isShapeColor,
  isStickerColor,
  isTextColor,
  normalizeConnectorColor,
} from "./colors";

export function connectorStyle(connector: Connector): ConnectorStyle {
  return {
    join: connector.join ?? DEFAULT_CONNECTOR_STYLE.join,
    dash: connector.dash ?? DEFAULT_CONNECTOR_STYLE.dash,
    color: normalizeConnectorColor(connector.color),
    start: connector.start ?? DEFAULT_CONNECTOR_STYLE.start,
    end: connector.end ?? DEFAULT_CONNECTOR_STYLE.end,
  };
}

const LEGACY_STICKER: Record<string, StickerColorId> = {
  yellow: "sticker-yellow",
  pink: "sticker-pink",
  blue: "sticker-blue",
  green: "sticker-green",
  orange: "sticker-peach",
  lavender: "sticker-lavender",
};

const LEGACY_SHAPE: Record<string, ShapeColorId> = {
  yellow: "shape-yellow-tint",
  pink: "shape-magenta-tint",
  blue: "shape-blue-tint",
  green: "shape-green-tint",
  orange: "shape-orange-tint",
  lavender: "shape-purple-tint",
};

const normalizeText = (object: BoardObject, color: string) => {
  if (!object.textColor && isTextColor(color)) object.textColor = color;
  object.color = "shape-white";
};

const normalizeSticky = (object: BoardObject, color: string) => {
  object.color = isStickerColor(color)
    ? color
    : (LEGACY_STICKER[color] ?? "sticker-yellow");
  object.textColor = undefined;
};

const neutralizeColor = (object: BoardObject) => {
  object.color = "shape-white";
  object.textColor = undefined;
};

const normalizeShape = (object: BoardObject, color: string) => {
  object.color = isShapeColor(color)
    ? color
    : (LEGACY_SHAPE[color] ?? "shape-blue-tint");
  object.textColor = undefined;
};

export const normalizeSavedColor = (object: BoardObject) => {
  const color = object.color as string;
  if (object.textColor && !isTextColor(object.textColor)) {
    object.textColor = undefined;
  }
  if (object.kind === "text") normalizeText(object, color);
  else if (object.kind === "sticky") normalizeSticky(object, color);
  else if (object.kind === "image" || object.kind === "section") {
    neutralizeColor(object);
  } else normalizeShape(object, color);
};

export function fontSizeOf(object: BoardObject): FontSize {
  return object.fontSize ?? "m";
}

export function canChangeFontSize(object: BoardObject) {
  return (
    object.kind === "rect" ||
    object.kind === "ellipse" ||
    object.kind === "diamond" ||
    object.kind === "text"
  );
}

export function fontSizePx(object: BoardObject): number | undefined {
  if (!canChangeFontSize(object)) return undefined;
  return FONT_SIZES[fontSizeOf(object)].px;
}

export function alignOf(object: BoardObject): TextAlign {
  if (object.kind === "section") return "left";
  if (object.align) return object.align;
  return object.kind === "sticky" || object.kind === "text" ? "left" : "center";
}
