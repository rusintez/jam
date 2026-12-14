export type Tool =
  | "select"
  | "hand"
  | "sticky"
  | "rect"
  | "ellipse"
  | "diamond"
  | "text"
  | "section";

export type ObjectKind =
  | "sticky"
  | "rect"
  | "ellipse"
  | "diamond"
  | "text"
  | "image"
  | "section";

export type StickerColorId =
  | "sticker-white"
  | "sticker-gray"
  | "sticker-salmon"
  | "sticker-peach"
  | "sticker-yellow"
  | "sticker-green"
  | "sticker-mint"
  | "sticker-blue"
  | "sticker-lavender"
  | "sticker-pink";

export type ShapeColorId =
  | "shape-black"
  | "shape-gray"
  | "shape-red"
  | "shape-orange"
  | "shape-yellow"
  | "shape-green"
  | "shape-teal"
  | "shape-blue"
  | "shape-purple"
  | "shape-magenta"
  | "shape-white"
  | "shape-gray-tint"
  | "shape-gray-soft"
  | "shape-red-tint"
  | "shape-orange-tint"
  | "shape-yellow-tint"
  | "shape-green-tint"
  | "shape-teal-tint"
  | "shape-blue-tint"
  | "shape-purple-tint"
  | "shape-magenta-tint"
  | "shape-white-tint";

export type ColorId = StickerColorId | ShapeColorId;
export type TextColorId =
  | "yellow"
  | "pink"
  | "blue"
  | "green"
  | "orange"
  | "lavender";

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type TextAlign = "left" | "center" | "right";
export type FontSize = "xs" | "s" | "m" | "l" | "xl";

export const FONT_SIZES: Record<FontSize, { label: string; px: number }> = {
  xs: { label: "XS", px: 12 },
  s: { label: "S", px: 14 },
  m: { label: "M", px: 18 },
  l: { label: "L", px: 24 },
  xl: { label: "XL", px: 32 },
};

export const FONT_SIZE_OPTIONS: FontSize[] = ["xl", "l", "m", "s", "xs"];

export type ConnectorSide = "n" | "e" | "s" | "w";
export type ConnectorJoin = "straight" | "curve" | "elbow";
export type ConnectorCap = "none" | "arrow" | "circle" | "diamond";
export type ConnectorColor = ShapeColorId;

export type ConnectorStyle = {
  join: ConnectorJoin;
  dash: "solid" | "dashed";
  color: ConnectorColor;
  start: ConnectorCap;
  end: ConnectorCap;
};

export const DEFAULT_CONNECTOR_STYLE: ConnectorStyle = {
  join: "curve",
  dash: "solid",
  color: "shape-gray",
  start: "none",
  end: "none",
};

export type Connector = {
  id: string;
  from: { objectId: string; side: ConnectorSide };
  to: { objectId: string; side: ConnectorSide };
  join?: ConnectorJoin;
  dash?: "solid" | "dashed";
  color?: ConnectorColor;
  start?: ConnectorCap;
  end?: ConnectorCap;
  /** Custom elbow vertices, excluding the two attached endpoints. */
  waypoints?: Point[];
  label?: string;
  labelAt?: number;
};

export type BoardObject = {
  id: string;
  kind: ObjectKind;
  text: string;
  /** Sanitized rich text, when the object has more than line breaks. */
  html?: string;
  /** Markdown source for sticky/text objects using Markdown mode. */
  markdown?: string;
  /** Text objects grow horizontally with their content until resized. */
  autoWidth?: boolean;
  color: ColorId;
  /** Text color for plain text objects. Fill colors still drive shapes. */
  textColor?: TextColorId;
  align?: TextAlign;
  fontSize?: FontSize;
  locked?: boolean;
  hidden?: boolean;
};

export type BoardGroup = {
  id: string;
  objectIds: string[];
};

export type BoardDoc = {
  version: 1;
  title: string;
  objects: Record<string, BoardObject>;
  connectors: Connector[];
  sizes: Record<string, Size>;
  order: string[];
  groups?: BoardGroup[];
};

export type BoardStateDoc = {
  doc: BoardDoc;
  positions: Record<string, Point>;
};

export type BoardSnapshot = BoardStateDoc & {
  selected: string[];
};

export type SavedViewport = { x: number; y: number; zoom: number };
