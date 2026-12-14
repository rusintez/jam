import type {
  BoardDoc,
  BoardStateDoc,
  ObjectKind,
  Point,
  Size,
  Tool,
} from "./types";

export const TOOLS: {
  tool: Tool;
  label: string;
  shortcut: string;
}[] = [
  { tool: "select", label: "Select", shortcut: "V" },
  { tool: "hand", label: "Hand", shortcut: "H" },
  { tool: "sticky", label: "Sticky note", shortcut: "S" },
  { tool: "rect", label: "Rectangle", shortcut: "R" },
  { tool: "ellipse", label: "Ellipse", shortcut: "O" },
  { tool: "diamond", label: "Diamond", shortcut: "D" },
  { tool: "text", label: "Text", shortcut: "T" },
  { tool: "section", label: "Section", shortcut: "F" },
];

export const KIND_LABEL: Record<ObjectKind, string> = {
  sticky: "Sticky note",
  rect: "Rectangle",
  ellipse: "Ellipse",
  diamond: "Diamond",
  text: "Text",
  image: "Image",
  section: "Section",
};

export const DEFAULT_SIZE: Record<ObjectKind, Size> = {
  sticky: { width: 200, height: 200 },
  rect: { width: 240, height: 120 },
  ellipse: { width: 220, height: 140 },
  diamond: { width: 200, height: 160 },
  text: { width: 320, height: 40 },
  image: { width: 320, height: 240 },
  section: { width: 640, height: 420 },
};

export const MIN_SIZE: Record<ObjectKind, Size> = {
  sticky: { width: 120, height: 120 },
  rect: { width: 40, height: 40 },
  ellipse: { width: 40, height: 40 },
  diamond: { width: 60, height: 60 },
  text: { width: 80, height: 24 },
  image: { width: 40, height: 40 },
  section: { width: 240, height: 160 },
};

const seedDoc = (): BoardDoc => ({
  version: 1,
  title: "Untitled board",
  objects: {
    welcome: {
      id: "welcome",
      kind: "sticky",
      text: "Welcome to the board.\n\nDouble-click any object to edit it. Drag to move, use a corner to resize.",
      color: "sticker-yellow",
    },
    shape: {
      id: "shape",
      kind: "rect",
      text: "Drag me",
      color: "shape-blue-tint",
    },
    note: {
      id: "note",
      kind: "text",
      text: "Press S for a sticky, T for text, or pick a shape below.",
      autoWidth: false,
      color: "shape-white",
      textColor: "lavender",
    },
  },
  connectors: [],
  sizes: {
    welcome: { width: 200, height: 200 },
    shape: { width: 240, height: 120 },
    note: { width: 384, height: 56 },
  },
  order: ["welcome", "shape", "note"],
});

const seedPositions = (): Record<string, Point> => ({
  welcome: { x: 120, y: 120 },
  shape: { x: 400, y: 160 },
  note: { x: 120, y: 384 },
});

export const createSeed = (): BoardStateDoc => ({
  doc: seedDoc(),
  positions: seedPositions(),
});
