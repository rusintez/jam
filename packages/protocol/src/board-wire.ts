import { z } from "zod";
import { zBoardSnapshot, zConnectorJoin, zFontSize, zTextAlign } from "./index";

const zPoint = z.tuple([z.number().finite(), z.number().finite()]);
const zSize = z.tuple([
  z.number().finite().positive(),
  z.number().finite().positive(),
]);
const zKind = z.enum(["s", "r", "e", "d", "t", "c", "i"]);
const zCode = z.object({
  lang: z.string().min(1).max(40),
  lines: z.number().int().nonnegative(),
  h: z.string().min(1).max(16),
});

const zObjectAdd = z.tuple([
  z.literal("+"),
  z.string(),
  zKind,
  zPoint,
  zSize,
  z.string(),
  z.string().nullish(),
  z.string().nullish(),
  zTextAlign.nullish(),
  zFontSize.nullish(),
  zCode.nullish(),
]);
const zObjectUpdate = z.tuple([
  z.literal("~"),
  z.string(),
  z.record(z.string(), z.unknown()),
]);
const zObjectRemove = z.tuple([z.literal("-"), z.string()]);
const zObjectRow = z.union([zObjectAdd, zObjectUpdate, zObjectRemove]);

const zConnectorAdd = z.tuple([
  z.literal("+"),
  z.string(),
  z.string(),
  z.string(),
  z.string().nullish(),
  zConnectorJoin.nullish(),
]);
const zConnectorUpdate = z.tuple([
  z.literal("~"),
  z.string(),
  z.record(z.string(), z.unknown()),
]);
const zConnectorRemove = z.tuple([z.literal("-"), z.string()]);
const zConnectorRow = z.union([
  zConnectorAdd,
  zConnectorUpdate,
  zConnectorRemove,
]);

const zGroupAdd = z.tuple([
  z.literal("+"),
  z.string(),
  z.array(z.string()).max(5_000),
]);
const zGroupUpdate = z.tuple([
  z.literal("~"),
  z.string(),
  z.record(z.string(), z.unknown()),
]);
const zGroupRemove = z.tuple([z.literal("-"), z.string()]);
const zGroupRow = z.union([zGroupAdd, zGroupUpdate, zGroupRemove]);

export const zBoardWireDelta = z.object({
  reset: z.boolean().optional(),
  title: z.tuple([z.string(), z.string()]).optional(),
  o: z.array(zObjectRow).max(5_000),
  e: z.array(zConnectorRow).max(2_000),
  g: z.array(zGroupRow).max(1_000),
});

export const zBoardWire = z.object({
  v: z.literal(1),
  r: z.number().int().nonnegative(),
  b: z.number().int().nonnegative(),
  title: z.string(),
  n: z.number().int().nonnegative(),
  e: z.number().int().nonnegative(),
  sel: z.array(z.string()).max(100),
  vp: z.tuple([z.number(), z.number(), z.number().positive()]),
  d: zBoardWireDelta,
});

export type IBoardWire = z.infer<typeof zBoardWire>;
export type BoardWire = IBoardWire;
export type IBoardSnapshot = z.infer<typeof zBoardSnapshot>;
export type BoardSnapshot = IBoardSnapshot;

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

const preview = (text: string) => text.slice(0, 300);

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

const diffField = (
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

const changedConnector = (
  old: BoardSnapshot["doc"]["connectors"][number],
  connector: BoardSnapshot["doc"]["connectors"][number],
) => {
  const changes: Record<string, unknown> = {};
  diffField(changes, "label", old.label, connector.label);
  diffField(changes, "join", old.join, connector.join);
  diffField(
    changes,
    "from",
    JSON.stringify(old.from),
    JSON.stringify(connector.from),
  );
  diffField(
    changes,
    "to",
    JSON.stringify(old.to),
    JSON.stringify(connector.to),
  );
  return Object.keys(changes).length
    ? (["~", connector.id, changes] as z.infer<typeof zConnectorUpdate>)
    : null;
};

const addConnector = (connector: BoardSnapshot["doc"]["connectors"][number]) =>
  [
    "+",
    connector.id,
    connector.from.objectId,
    connector.to.objectId,
    connector.label,
    connector.join,
  ] as z.infer<typeof zConnectorAdd>;

const connectorRows = (
  previous: BoardSnapshot | null,
  current: BoardSnapshot,
  limit: number,
) => {
  if (!previous) {
    return current.doc.connectors.slice(0, limit).map(addConnector);
  }
  const before = new Map(
    previous.doc.connectors.map(connector => [connector.id, connector]),
  );
  const rows: z.infer<typeof zConnectorRow>[] = [];
  for (const connector of current.doc.connectors) {
    const old = before.get(connector.id);
    const row = old
      ? changedConnector(old, connector)
      : addConnector(connector);
    if (row) rows.push(row);
    before.delete(connector.id);
  }
  for (const id of before.keys()) rows.push(["-", id]);
  return rows;
};

const resetGroupRows = (current: BoardSnapshot, limit: number) =>
  (current.doc.groups ?? [])
    .slice(0, limit)
    .map(
      group => ["+", group.id, group.objectIds] as z.infer<typeof zGroupAdd>,
    );

const groupRows = (
  previous: BoardSnapshot | null,
  current: BoardSnapshot,
  limit: number,
) => {
  if (!previous) return resetGroupRows(current, limit);
  const before = new Map(
    (previous.doc.groups ?? []).map(group => [group.id, group]),
  );
  const rows: z.infer<typeof zGroupRow>[] = [];
  for (const group of current.doc.groups ?? []) {
    const old = before.get(group.id);
    if (!old) {
      rows.push(["+", group.id, group.objectIds]);
    } else if (
      JSON.stringify(old.objectIds) !== JSON.stringify(group.objectIds)
    ) {
      rows.push(["~", group.id, { objectIds: group.objectIds }]);
    }
    before.delete(group.id);
  }
  for (const id of before.keys()) rows.push(["-", id]);
  return rows;
};

const objectRows = (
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

const previousSnapshot = (value?: BoardSnapshot | null) =>
  value ? zBoardSnapshot.parse(value) : null;

const baseRevision = (
  previous: BoardSnapshot | null,
  rev: number,
  baseRev?: number,
) => (previous ? (baseRev ?? rev - 1) : 0);

const titleDelta = (previous: BoardSnapshot | null, current: BoardSnapshot) =>
  previous && previous.doc.title !== current.doc.title
    ? [previous.doc.title, current.doc.title]
    : undefined;

export function encodeBoardWire(
  current: BoardSnapshot,
  options: {
    rev: number;
    baseRev?: number;
    previous?: BoardSnapshot | null;
    selected?: string[];
    viewport?: [number, number, number];
    limit?: number;
  },
): BoardWire {
  const parsed = zBoardSnapshot.parse(current);
  const previous = previousSnapshot(options.previous);
  const reset = !previous;
  const baseRev = baseRevision(previous, options.rev, options.baseRev);
  const titleChange = titleDelta(previous, parsed);
  const limit = Math.max(1, Math.min(options.limit ?? 40, 80));
  return zBoardWire.parse({
    v: 1,
    r: options.rev,
    b: baseRev,
    title: parsed.doc.title,
    n: parsed.doc.order.length,
    e: parsed.doc.connectors.length,
    sel: options.selected ?? [],
    vp: options.viewport ?? [0, 0, 1],
    d: {
      reset,
      title: titleChange,
      o: objectRows(previous, parsed, limit),
      e: connectorRows(previous, parsed, limit),
      g: groupRows(previous, parsed, limit),
    },
  });
}

export const parseBoardWire = (value: unknown) => zBoardWire.parse(value);
