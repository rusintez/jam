import { z } from "zod";
import {
  zBoardSnapshot,
  zConnectorCap,
  zConnectorJoin,
  zConnectorSide,
  zFontSize,
  zObjectKind,
  zTextAlign,
} from "./index";

const zPointTuple = z.tuple([z.number().finite(), z.number().finite()]);
const zSizeTuple = z.tuple([
  z.number().finite().positive(),
  z.number().finite().positive(),
]);

export const zWireObject = z.object({
  id: z.string().min(1).max(120),
  kind: zObjectKind,
  point: zPointTuple,
  size: zSizeTuple,
  text: z.string(),
  color: z.string().min(1).max(80),
  textColor: z.string().max(80).optional(),
  align: zTextAlign.optional(),
  fontSize: zFontSize.optional(),
  autoWidth: z.boolean().optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

export const zWireConnector = z.object({
  id: z.string().min(1).max(120),
  from: z.object({ objectId: z.string(), side: zConnectorSide }),
  to: z.object({ objectId: z.string(), side: zConnectorSide }),
  join: zConnectorJoin.optional(),
  label: z.string().max(500).optional(),
  start: zConnectorCap.optional(),
  end: zConnectorCap.optional(),
});

export const zWireGroup = z.object({
  id: z.string().min(1).max(120),
  objectIds: z.array(z.string()).max(5_000),
});

export const zBoardWire = z.object({
  version: z.literal(1),
  title: z.string().min(1).max(200),
  objects: z.array(zWireObject).max(5_000),
  connectors: z.array(zWireConnector).max(2_000),
  groups: z.array(zWireGroup).max(1_000),
});

export type BoardWire = z.infer<typeof zBoardWire>;
export type BoardSnapshot = z.infer<typeof zBoardSnapshot>;

const splitRow = (line: string) => {
  const fields: string[] = [];
  let current = "";
  let quoted = false;
  let escaped = false;
  for (const char of line) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      current += char;
      escaped = true;
      continue;
    }
    if (char === '"') {
      quoted = !quoted;
      current += char;
      continue;
    }
    if (char === "|" && !quoted) {
      fields.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  fields.push(current);
  return fields;
};

const quoted = (value: string) => JSON.stringify(value);

const readQuoted = (value: string) => {
  if (!value.startsWith('"')) return value;
  return JSON.parse(value) as string;
};

const optional = (value: string) => value || undefined;

const encodeObject = (object: z.infer<typeof zWireObject>) =>
  [
    "O",
    object.id,
    object.kind,
    object.point.join(","),
    object.size.join(","),
    quoted(object.text),
    object.color,
    object.textColor ?? "",
    object.align ?? "",
    object.fontSize ?? "",
    object.autoWidth ? "1" : "",
    object.locked ? "1" : "",
    object.hidden ? "1" : "",
  ].join("|");

const encodeConnector = (connector: z.infer<typeof zWireConnector>) =>
  [
    "E",
    connector.id,
    connector.from.objectId,
    connector.from.side,
    connector.to.objectId,
    connector.to.side,
    connector.join ?? "",
    connector.label ? quoted(connector.label) : "",
    connector.start ?? "",
    connector.end ?? "",
  ].join("|");

const encodeGroup = (group: z.infer<typeof zWireGroup>) =>
  ["G", group.id, group.objectIds.join(",")].join("|");

export function encodeBoard(snapshot: BoardSnapshot) {
  const parsed = zBoardSnapshot.parse(snapshot);
  const wire: BoardWire = {
    version: 1,
    title: parsed.doc.title,
    objects: parsed.doc.order.flatMap(id => {
      const object = parsed.doc.objects[id];
      const point = parsed.positions[id];
      const size = parsed.doc.sizes[id];
      if (!object || !point || !size) return [];
      return [
        {
          id,
          kind: object.kind,
          point: [point.x, point.y] as [number, number],
          size: [size.width, size.height] as [number, number],
          text: object.text,
          color: object.color,
          textColor: object.textColor,
          align: object.align,
          fontSize: object.fontSize,
          autoWidth: object.autoWidth,
          locked: object.locked,
          hidden: object.hidden,
        },
      ];
    }),
    connectors: parsed.doc.connectors.map(connector => ({
      id: connector.id,
      from: connector.from,
      to: connector.to,
      join: connector.join,
      label: connector.label,
      start: connector.start,
      end: connector.end,
    })),
    groups: parsed.doc.groups ?? [],
  };
  return [
    `B|1|${quoted(wire.title)}`,
    ...wire.objects.map(encodeObject),
    ...wire.connectors.map(encodeConnector),
    ...wire.groups.map(encodeGroup),
  ].join("\n");
}

const decodeObject = (fields: string[]): z.infer<typeof zWireObject> => {
  const [id, kind, point, size, text, color] = fields;
  const [x, y] = point.split(",").map(Number);
  const [width, height] = size.split(",").map(Number);
  return zWireObject.parse({
    id,
    kind,
    point: [x, y],
    size: [width, height],
    text: readQuoted(text),
    color,
    textColor: optional(fields[6]),
    align: optional(fields[7]),
    fontSize: optional(fields[8]),
    autoWidth: fields[9] === "1" ? true : undefined,
    locked: fields[10] === "1" ? true : undefined,
    hidden: fields[11] === "1" ? true : undefined,
  });
};

const decodeConnector = (fields: string[]): z.infer<typeof zWireConnector> =>
  zWireConnector.parse({
    id: fields[1],
    from: { objectId: fields[2], side: fields[3] },
    to: { objectId: fields[4], side: fields[5] },
    join: optional(fields[6]),
    label: fields[7] ? readQuoted(fields[7]) : undefined,
    start: optional(fields[8]),
    end: optional(fields[9]),
  });

const decodeGroup = (fields: string[]): z.infer<typeof zWireGroup> =>
  zWireGroup.parse({
    id: fields[1],
    objectIds: fields[2] ? fields[2].split(",") : [],
  });

export function decodeBoard(text: string): BoardWire {
  let title = "";
  const objects: z.infer<typeof zWireObject>[] = [];
  const connectors: z.infer<typeof zWireConnector>[] = [];
  const groups: z.infer<typeof zWireGroup>[] = [];
  for (const line of text.split("\n")) {
    if (!line) continue;
    const fields = splitRow(line);
    if (fields[0] === "B") title = readQuoted(fields[2]);
    if (fields[0] === "O") objects.push(decodeObject(fields.slice(1)));
    if (fields[0] === "E") connectors.push(decodeConnector(fields));
    if (fields[0] === "G") groups.push(decodeGroup(fields));
  }
  return zBoardWire.parse({ version: 1, title, objects, connectors, groups });
}

export function boardWireToSnapshot(wire: BoardWire): BoardSnapshot {
  const objects: BoardSnapshot["doc"]["objects"] = {};
  const sizes: BoardSnapshot["doc"]["sizes"] = {};
  const positions: BoardSnapshot["positions"] = {};
  for (const object of wire.objects) {
    objects[object.id] = {
      id: object.id,
      kind: object.kind,
      text: object.text,
      color: object.color,
      textColor: object.textColor,
      align: object.align,
      fontSize: object.fontSize,
      autoWidth: object.autoWidth,
      locked: object.locked,
      hidden: object.hidden,
    };
    sizes[object.id] = { width: object.size[0], height: object.size[1] };
    positions[object.id] = { x: object.point[0], y: object.point[1] };
  }
  return zBoardSnapshot.parse({
    doc: {
      version: 1,
      title: wire.title,
      objects,
      sizes,
      order: wire.objects.map(object => object.id),
      connectors: wire.connectors,
      groups: wire.groups,
    },
    positions,
  });
}
