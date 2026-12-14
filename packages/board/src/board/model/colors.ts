import type {
  BoardObject,
  ColorId,
  ConnectorColor,
  ObjectKind,
  ShapeColorId,
  StickerColorId,
  TextColorId,
} from "./types";
import { DEFAULT_CONNECTOR_STYLE } from "./types";

export type ColorSpec = {
  fill: string;
  ink: string;
  border?: string;
  label: string;
  palette: "sticker" | "shape";
  variant?: "solid" | "tint";
};

const darkInk = (fill: string) => {
  const value = Number.parseInt(fill.slice(1), 16);
  const channel = (offset: number) =>
    Math.round(((value >> offset) & 0xff) * 0.2)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(16)}${channel(8)}${channel(0)}`;
};

const whiteInk = "#ffffff";

const sticker = (fill: string, label: string): ColorSpec => ({
  fill,
  ink: darkInk(fill),
  label,
  palette: "sticker",
});

const solid = (
  fill: string,
  ink: string,
  border: string,
  label: string,
): ColorSpec => ({
  fill,
  ink,
  border,
  label,
  palette: "shape",
  variant: "solid",
});

const tint = (fill: string, border: string, label: string): ColorSpec => ({
  fill,
  ink: darkInk(fill),
  border,
  label,
  palette: "shape",
  variant: "tint",
});

export const COLORS: Record<ColorId, ColorSpec> = {
  "sticker-white": sticker("#ffffff", "White"),
  "sticker-gray": sticker("#e6e6e6", "Light gray"),
  "sticker-salmon": sticker("#ffafa3", "Salmon"),
  "sticker-peach": sticker("#ffd3a9", "Peach"),
  "sticker-yellow": sticker("#ffe299", "Yellow"),
  "sticker-green": sticker("#b2efbd", "Green"),
  "sticker-mint": sticker("#b3f4ee", "Mint"),
  "sticker-blue": sticker("#a8daff", "Blue"),
  "sticker-lavender": sticker("#d3bdff", "Lavender"),
  "sticker-pink": sticker("#fea8dc", "Pink"),
  "shape-black": solid("#1e1e1e", whiteInk, "#242424", "Black"),
  "shape-gray": solid("#757575", whiteInk, "#424242", "Gray"),
  "shape-red": solid("#f34822", whiteInk, "#bd2914", "Red"),
  "shape-orange": solid("#ff9e42", darkInk("#ff9e42"), "#eb7501", "Orange"),
  "shape-yellow": solid("#ffc942", darkInk("#ffc942"), "#e8a302", "Yellow"),
  "shape-green": solid("#65d675", darkInk("#65d675"), "#419c4e", "Green"),
  "shape-teal": solid("#5ad8cc", darkInk("#5ad8cc"), "#369e94", "Teal"),
  "shape-blue": solid("#3cadff", whiteInk, "#007ad3", "Blue"),
  "shape-purple": solid("#874fff", whiteInk, "#5427b4", "Purple"),
  "shape-magenta": solid("#f849c1", whiteInk, "#b42487", "Magenta"),
  "shape-white": solid("#ffffff", darkInk("#ffffff"), "#757575", "White"),
  "shape-gray-tint": tint("#b3b3b3", "#797979", "Gray"),
  "shape-gray-soft": tint("#d9d9d9", "#a5a5a5", "Light gray"),
  "shape-red-tint": tint("#ffc7c2", "#f34822", "Light red"),
  "shape-orange-tint": tint("#ffe0c2", "#ff9e42", "Light orange"),
  "shape-yellow-tint": tint("#ffecbd", "#ffc942", "Light yellow"),
  "shape-green-tint": tint("#cdf4d4", "#65d675", "Light green"),
  "shape-teal-tint": tint("#c5fbf6", "#5ad8cc", "Light teal"),
  "shape-blue-tint": tint("#c2e5ff", "#3cadff", "Light blue"),
  "shape-purple-tint": tint("#dccbff", "#874fff", "Light purple"),
  "shape-magenta-tint": tint("#ffc2ec", "#f849c1", "Light magenta"),
  "shape-white-tint": tint("#f5f5f5", "#929292", "Off-white"),
};

export const STICKER_COLOR_IDS: StickerColorId[] = [
  "sticker-white",
  "sticker-gray",
  "sticker-salmon",
  "sticker-peach",
  "sticker-yellow",
  "sticker-green",
  "sticker-mint",
  "sticker-blue",
  "sticker-lavender",
  "sticker-pink",
];

export const SHAPE_SOLID_COLOR_IDS: ShapeColorId[] = [
  "shape-black",
  "shape-gray",
  "shape-red",
  "shape-orange",
  "shape-yellow",
  "shape-green",
  "shape-teal",
  "shape-blue",
  "shape-purple",
  "shape-magenta",
  "shape-white",
];

export const SHAPE_TINT_COLOR_IDS: ShapeColorId[] = [
  "shape-gray-tint",
  "shape-gray-soft",
  "shape-red-tint",
  "shape-orange-tint",
  "shape-yellow-tint",
  "shape-green-tint",
  "shape-teal-tint",
  "shape-blue-tint",
  "shape-purple-tint",
  "shape-magenta-tint",
  "shape-white-tint",
];

export const SHAPE_COLOR_IDS: ShapeColorId[] = [
  ...SHAPE_SOLID_COLOR_IDS,
  ...SHAPE_TINT_COLOR_IDS,
];

export const COLOR_IDS: ColorId[] = [...STICKER_COLOR_IDS, ...SHAPE_COLOR_IDS];

const LEGACY_EDGE: Record<string, ShapeColorId> = {
  ink: "shape-gray",
  purple: "shape-purple",
  blue: "shape-blue",
  green: "shape-green",
  orange: "shape-orange",
  red: "shape-red",
};

export const normalizeConnectorColor = (
  color: string | undefined,
): ConnectorColor => {
  if (color && isShapeColor(color)) return color;
  return LEGACY_EDGE[color ?? ""] ?? DEFAULT_CONNECTOR_STYLE.color;
};

export const EDGE_COLORS: Record<
  ConnectorColor,
  { stroke: string; label: string }
> = Object.fromEntries(
  SHAPE_COLOR_IDS.map(color => {
    const spec = COLORS[color];
    return [
      color,
      {
        stroke: spec.border ?? "#242424",
        label: `${spec.variant === "tint" ? "Tint" : "Solid"} ${spec.label}`,
      },
    ];
  }),
) as Record<ConnectorColor, { stroke: string; label: string }>;

export const EDGE_COLOR_IDS = SHAPE_COLOR_IDS;

export const TEXT_COLORS: Record<TextColorId, { ink: string; label: string }> =
  {
    yellow: { ink: "#6b5100", label: "Yellow" },
    pink: { ink: "#8c2f52", label: "Pink" },
    blue: { ink: "#1f4f7a", label: "Blue" },
    green: { ink: "#1e5c3a", label: "Green" },
    orange: { ink: "#7a4310", label: "Orange" },
    lavender: { ink: "#4b3b8f", label: "Lavender" },
  };

export const TEXT_COLOR_IDS = Object.keys(TEXT_COLORS) as TextColorId[];

const stickerSet = new Set<string>(STICKER_COLOR_IDS);
const shapeSet = new Set<string>(SHAPE_COLOR_IDS);
const textSet = new Set<string>(TEXT_COLOR_IDS);

export const isStickerColor = (color: string): color is StickerColorId =>
  stickerSet.has(color);

export const isShapeColor = (color: string): color is ShapeColorId =>
  shapeSet.has(color);

export const isTextColor = (color: string): color is TextColorId =>
  textSet.has(color);

export type ColorPalette = "text" | "sticker" | "shape";

export const gridWorldSpacing = (zoom: number): number => {
  let spacing = 24;
  const safeZoom = Math.max(0.0001, zoom);
  while (spacing * safeZoom < 8) spacing *= 4;
  while (spacing * safeZoom >= 32) spacing /= 2;
  return spacing;
};

export const colorPaletteForObjects = (
  objects: BoardObject[],
): ColorPalette | null => {
  if (!objects.length) return null;
  if (
    objects.some(
      object => object.kind === "text" && /<pre[\s>]/i.test(object.html ?? ""),
    )
  ) {
    return null;
  }
  if (objects.every(object => object.kind === "text")) return "text";
  if (objects.every(object => object.kind === "sticky")) return "sticker";
  if (
    objects.every(
      object =>
        object.kind === "rect" ||
        object.kind === "ellipse" ||
        object.kind === "diamond",
    )
  ) {
    return "shape";
  }
  return null;
};

export const colorForKind = (kind: ObjectKind): ColorId => {
  if (kind === "sticky") return "sticker-yellow";
  if (kind === "rect" || kind === "ellipse" || kind === "diamond") {
    return "shape-blue-tint";
  }
  return "shape-white";
};
