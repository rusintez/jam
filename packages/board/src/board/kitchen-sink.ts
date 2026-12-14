import type { BoardDoc, BoardStateDoc, Connector } from "./model";
import { EDGE_COLOR_IDS } from "./model";

const imagePixel =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#dbeafe"/><text x="160" y="110" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#1e3a8a">Image</text></svg>',
  );

const connectors: Connector[] = [
  {
    id: "connector-straight",
    from: { objectId: "sticky", side: "e" },
    to: { objectId: "rect", side: "w" },
    join: "straight",
    dash: "solid",
    color: "shape-red",
    start: "none",
    end: "arrow",
    label: "straight arrow",
  },
  {
    id: "connector-curve",
    from: { objectId: "rect", side: "e" },
    to: { objectId: "ellipse", side: "w" },
    join: "curve",
    dash: "dashed",
    color: "shape-blue",
    start: "circle",
    end: "arrow",
    label: "curved dashed",
  },
  {
    id: "connector-elbow",
    from: { objectId: "ellipse", side: "s" },
    to: { objectId: "diamond", side: "n" },
    join: "elbow",
    color: "shape-purple",
    start: "diamond",
    end: "diamond",
    waypoints: [{ x: 1160, y: 520 }],
    label: "elbow",
  },
  ...EDGE_COLOR_IDS.slice(0, 4).map((color, index): Connector => ({
    id: `connector-color-${color}`,
    from: { objectId: "section", side: "e" },
    to: { objectId: "sticky", side: "s" },
    join: index % 2 ? "curve" : "straight",
    color,
    start: index === 0 ? "arrow" : "none",
    end: index === 1 ? "circle" : "arrow",
    label: `color ${color}`,
  })),
];

const kitchenObjects: BoardDoc["objects"] = {
  sticky: {
    id: "sticky",
    kind: "sticky",
    text: "Sticky markdown bold item second quote",
    html: "<h1>Sticky markdown</h1><ul><li><strong>bold</strong> item</li><li>second</li></ul><blockquote><p>quote</p></blockquote>",
    markdown: "# Sticky markdown\n\n- **bold** item\n- second\n\n> quote",
    color: "sticker-yellow",
  },
  rect: {
    id: "rect",
    kind: "rect",
    text: "Rectangle",
    color: "shape-blue-tint",
    align: "center",
  },
  ellipse: {
    id: "ellipse",
    kind: "ellipse",
    text: "Ellipse",
    color: "shape-red-tint",
    fontSize: "l",
  },
  diamond: {
    id: "diamond",
    kind: "diamond",
    text: "Diamond",
    color: "shape-green",
    align: "right",
  },
  text: {
    id: "text",
    kind: "text",
    text: "Text object with a lavender ink color.",
    color: "shape-white",
    textColor: "lavender",
    autoWidth: false,
  },
  image: {
    id: "image",
    kind: "image",
    text: imagePixel,
    html: `<img src="${imagePixel}" alt="Kitchen sink image" />`,
    color: "shape-white",
  },
  section: {
    id: "section",
    kind: "section",
    text: "Section / frame",
    color: "shape-white",
  },
  locked: {
    id: "locked",
    kind: "rect",
    text: "Locked object",
    color: "shape-gray-tint",
    locked: true,
  },
  hidden: {
    id: "hidden",
    kind: "rect",
    text: "Hidden object",
    color: "shape-magenta-tint",
    hidden: true,
  },
};

const kitchenSizes: BoardDoc["sizes"] = {
  sticky: { width: 220, height: 330 },
  rect: { width: 260, height: 140 },
  ellipse: { width: 240, height: 160 },
  diamond: { width: 220, height: 180 },
  text: { width: 380, height: 64 },
  image: { width: 320, height: 200 },
  section: { width: 640, height: 420 },
  locked: { width: 220, height: 120 },
  hidden: { width: 220, height: 120 },
};

const kitchenOrder = [
  "section",
  "sticky",
  "rect",
  "ellipse",
  "diamond",
  "text",
  "image",
  "locked",
  "hidden",
];

export const createKitchenSink = (): BoardStateDoc => ({
  doc: {
    version: 1,
    title: "Kitchen sink",
    objects: kitchenObjects,
    connectors,
    sizes: kitchenSizes,
    order: kitchenOrder,
    groups: [{ id: "group-basic", objectIds: ["rect", "ellipse"] }],
  },
  positions: {
    section: { x: 80, y: 80 },
    sticky: { x: 120, y: 160 },
    rect: { x: 440, y: 160 },
    ellipse: { x: 800, y: 160 },
    diamond: { x: 1120, y: 160 },
    text: { x: 80, y: 540 },
    image: { x: 520, y: 440 },
    locked: { x: 840, y: 700 },
    hidden: { x: 1120, y: 700 },
  },
});
