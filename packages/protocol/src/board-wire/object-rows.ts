import type { z } from "zod";
import { zKind, zObjectAdd, zObjectRow, zObjectUpdate } from "./schema";
import type { BoardSnapshot } from "./schema";

const KIND_TO_CODE: Record<string, z.infer<typeof zKind>> = {
  sticky: "s",
  rect: "r",
  ellipse: "e",
  diamond: "d",
  text: "t",
  image: "i",
};

const hash = (text: string) => {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0).toString(16).padStart(8, "0");
};

const codeMeta = (object: { html?: string; text: string }) => {
  if (!object.html || !/<pre><code/i.test(object.html)) return undefined;
  const language = /language-([\w+#-]+)/i.exec(object.html)?.[1] ?? "plain";
  return {
    lang: language,
    lines: object.text ? object.text.split("\n").length : 0,
    h: hash(object.text),
  };
};

export const preview = (text: string) => text.slice(0, 300);

const addObject = (
  snapshot: BoardSnapshot,
  id: string,
): z.infer<typeof zObjectAdd> | null => {
  const object = snapshot.doc.objects[id];
  const point = snapshot.positions[id];
  const size = snapshot.doc.sizes[id];
  if (!object || !point || !size) return null;
  const code = codeMeta(object);
  return [
    "+",
    id,
    code ? "c" : (KIND_TO_CODE[object.kind] ?? "t"),
    [point.x, point.y],
    [size.width, size.height],
    preview(object.text),
    object.color,
    object.textColor,
    object.align,
    object.fontSize,
    code,
  ];
};

export const diffField = (
  changes: Record<string, unknown>,
  key: string,
  before: unknown,
  after: unknown,
) => {
  if (before !== after) changes[key] = after;
};

const pointChanges = (
  previous: BoardSnapshot,
  current: BoardSnapshot,
  id: string,
) => {
  const point = current.positions[id];
  const oldPoint = previous.positions[id];
  if (!point || !oldPoint) return {};
  if (point.x === oldPoint.x && point.y === oldPoint.y) return {};
  return { x: point.x, y: point.y };
};

const sizeChanges = (
  previous: BoardSnapshot,
  current: BoardSnapshot,
  id: string,
) => {
  const size = current.doc.sizes[id];
  const oldSize = previous.doc.sizes[id];
  if (!size || !oldSize) return {};
  if (size.width === oldSize.width && size.height === oldSize.height) return {};
  return { width: size.width, height: size.height };
};

const styleChanges = (
  before: BoardSnapshot["doc"]["objects"][string],
  after: BoardSnapshot["doc"]["objects"][string],
) => {
  const changes: Record<string, unknown> = {};
  if (before.text !== after.text) changes.text = preview(after.text);
  diffField(changes, "color", before.color, after.color);
  diffField(changes, "textColor", before.textColor, after.textColor);
  diffField(changes, "align", before.align, after.align);
  diffField(changes, "fontSize", before.fontSize, after.fontSize);
  return changes;
};

const changedObject = (
  previous: BoardSnapshot,
  current: BoardSnapshot,
  id: string,
) => {
  const before = previous.doc.objects[id];
  const after = current.doc.objects[id];
  if (!before || !after) return null;
  const changes: Record<string, unknown> = {
    ...pointChanges(previous, current, id),
    ...sizeChanges(previous, current, id),
    ...styleChanges(before, after),
  };
  const code = codeMeta(after);
  if (code) changes.code = code;
  return Object.keys(changes).length
    ? (["~", id, changes] as z.infer<typeof zObjectUpdate>)
    : null;
};

export const objectRows = (
  previous: BoardSnapshot | null,
  current: BoardSnapshot,
  limit: number,
) => {
  if (!previous) {
    return current.doc.order.slice(0, limit).flatMap(id => {
      const row = addObject(current, id);
      return row ? [row] : [];
    });
  }
  const ids = new Set(current.doc.order);
  const rows: z.infer<typeof zObjectRow>[] = [];
  for (const id of current.doc.order) {
    const row = previous.doc.objects[id]
      ? changedObject(previous, current, id)
      : addObject(current, id);
    if (row) rows.push(row);
  }
  for (const id of previous.doc.order) {
    if (!ids.has(id)) rows.push(["-", id]);
  }
  return rows;
};
