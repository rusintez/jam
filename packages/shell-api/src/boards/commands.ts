import { z } from "zod";
import {
  zBoardConnectorCap,
  zBoardConnectorJoin,
  zBoardConnectorSide,
  zBoardFontSize,
  zBoardTextAlign,
  type IBoardSnapshot,
} from "../contracts";

const zPointInput = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

const zSizeInput = z.object({
  width: z.number().finite().positive().max(4_000).optional(),
  height: z.number().finite().positive().max(4_000).optional(),
});

const addBase = zPointInput.merge(zSizeInput).extend({
  id: z.string().min(1).max(120).optional(),
  color: z.string().max(80).optional(),
});

export const zBoardAction = z.discriminatedUnion("type", [
  addBase.extend({
    type: z.literal("add_sticky"),
    text: z.string().max(4_000),
  }),
  addBase.extend({
    type: z.literal("add_shape"),
    kind: z.enum(["rect", "ellipse", "diamond"]),
    text: z.string().max(4_000).optional(),
  }),
  addBase.extend({
    type: z.literal("add_text"),
    text: z.string().max(4_000),
  }),
  z.object({
    type: z.literal("update_text"),
    objectId: z.string().min(1).max(120),
    text: z.string().max(4_000),
  }),
  z.object({
    type: z.literal("move_object"),
    objectId: z.string().min(1).max(120),
    x: z.number().finite(),
    y: z.number().finite(),
  }),
  z.object({
    type: z.literal("resize_object"),
    objectId: z.string().min(1).max(120),
    width: z.number().finite().positive().max(4_000),
    height: z.number().finite().positive().max(4_000),
    x: z.number().finite().optional(),
    y: z.number().finite().optional(),
  }),
  z.object({
    type: z.literal("delete_object"),
    objectId: z.string().min(1).max(120),
  }),
  z.object({
    type: z.literal("set_style"),
    objectIds: z.array(z.string().min(1).max(120)).min(1).max(24),
    color: z.string().max(80).optional(),
    align: zBoardTextAlign.optional(),
    fontSize: zBoardFontSize.optional(),
  }),
  z.object({
    type: z.literal("add_connector"),
    fromId: z.string().min(1).max(120),
    toId: z.string().min(1).max(120),
    fromSide: zBoardConnectorSide.optional(),
    toSide: zBoardConnectorSide.optional(),
    label: z.string().max(500).optional(),
    join: zBoardConnectorJoin.optional(),
  }),
  z.object({
    type: z.literal("update_connector"),
    connectorId: z.string().min(1).max(120),
    label: z.string().max(500).optional(),
    join: zBoardConnectorJoin.optional(),
    start: zBoardConnectorCap.optional(),
    end: zBoardConnectorCap.optional(),
  }),
  z.object({
    type: z.literal("delete_connector"),
    connectorId: z.string().min(1).max(120),
  }),
  z.object({
    type: z.literal("group_objects"),
    objectIds: z.array(z.string().min(1).max(120)).min(2).max(24),
  }),
  z.object({
    type: z.literal("set_title"),
    title: z.string().trim().min(1).max(200),
  }),
]);
export type IBoardAction = z.infer<typeof zBoardAction>;

export const zBoardActions = z.array(zBoardAction).min(1).max(24);

type IAddAction = Extract<
  IBoardAction,
  { type: "add_sticky" | "add_shape" | "add_text" }
>;

const COLORS: Record<string, string> = {
  sticky: "#fef3c7",
  rect: "#e0f2fe",
  ellipse: "#dcfce7",
  diamond: "#fae8ff",
  text: "transparent",
};

const newId = (prefix: string) =>
  `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

const addKind = (
  action: IAddAction,
): "sticky" | "text" | "rect" | "ellipse" | "diamond" => {
  if (action.type === "add_sticky") return "sticky";
  if (action.type === "add_text") return "text";
  return action.kind ?? "rect";
};

const addDefaults = (action: IAddAction) => {
  const kind = addKind(action);
  const text = kind === "text";
  return {
    kind,
    width: action.width ?? (text ? 260 : 220),
    height: action.height ?? (text ? 80 : 140),
    color: action.color ?? COLORS[kind] ?? "#e0f2fe",
  };
};

const addObject = (snapshot: IBoardSnapshot, action: IAddAction) => {
  const id = action.id ?? newId("o");
  if (snapshot.doc.objects[id]) throw new Error(`Object ${id} already exists`);
  const defaults = addDefaults(action);
  snapshot.doc.objects[id] = {
    id,
    kind: defaults.kind,
    text: action.text ?? "",
    color: defaults.color,
  };
  snapshot.doc.sizes[id] = {
    width: defaults.width,
    height: defaults.height,
  };
  snapshot.positions[id] = { x: action.x, y: action.y };
  snapshot.doc.order.push(id);
  return id;
};

const requireObject = (snapshot: IBoardSnapshot, objectId: string) => {
  const object = snapshot.doc.objects[objectId];
  if (!object) throw new Error(`Object ${objectId} not found`);
  return object;
};

const removeObject = (snapshot: IBoardSnapshot, objectId: string) => {
  requireObject(snapshot, objectId);
  delete snapshot.doc.objects[objectId];
  delete snapshot.doc.sizes[objectId];
  delete snapshot.positions[objectId];
  snapshot.doc.order = snapshot.doc.order.filter(id => id !== objectId);
  snapshot.doc.connectors = snapshot.doc.connectors.filter(
    connector =>
      connector.from.objectId !== objectId &&
      connector.to.objectId !== objectId,
  );
  if (snapshot.doc.groups) {
    snapshot.doc.groups = snapshot.doc.groups
      .map(group => ({
        ...group,
        objectIds: group.objectIds.filter(id => id !== objectId),
      }))
      .filter(group => group.objectIds.length > 0);
  }
};

type IObjectAction = Extract<
  IBoardAction,
  {
    type:
      | "update_text"
      | "move_object"
      | "resize_object"
      | "delete_object"
      | "set_style";
  }
>;

const applyStyle = (
  snapshot: IBoardSnapshot,
  action: Extract<IObjectAction, { type: "set_style" }>,
) => {
  for (const id of action.objectIds) {
    const object = requireObject(snapshot, id);
    if (action.color !== undefined) object.color = action.color;
    if (action.align !== undefined) object.align = action.align;
    if (action.fontSize !== undefined) object.fontSize = action.fontSize;
  }
  return `set_style:${action.objectIds.length}`;
};

const applyResize = (
  snapshot: IBoardSnapshot,
  action: Extract<IObjectAction, { type: "resize_object" }>,
) => {
  requireObject(snapshot, action.objectId);
  snapshot.doc.sizes[action.objectId] = {
    width: action.width,
    height: action.height,
  };
  if (action.x !== undefined && action.y !== undefined) {
    snapshot.positions[action.objectId] = { x: action.x, y: action.y };
  }
  return `resize_object:${action.objectId}`;
};

const applyObjectAction = (
  snapshot: IBoardSnapshot,
  action: IObjectAction,
): string => {
  if (action.type === "update_text") {
    requireObject(snapshot, action.objectId).text = action.text;
    return `update_text:${action.objectId}`;
  }
  if (action.type === "move_object") {
    requireObject(snapshot, action.objectId);
    snapshot.positions[action.objectId] = { x: action.x, y: action.y };
    return `move_object:${action.objectId}`;
  }
  if (action.type === "resize_object") {
    return applyResize(snapshot, action);
  }
  if (action.type === "delete_object") {
    removeObject(snapshot, action.objectId);
    return `delete_object:${action.objectId}`;
  }
  return applyStyle(snapshot, action);
};

type IConnectorAction = Extract<
  IBoardAction,
  { type: "add_connector" | "update_connector" | "delete_connector" }
>;

const addConnector = (
  snapshot: IBoardSnapshot,
  action: Extract<IConnectorAction, { type: "add_connector" }>,
) => {
  if (
    !snapshot.doc.objects[action.fromId] ||
    !snapshot.doc.objects[action.toId]
  ) {
    throw new Error("Connector endpoints must exist");
  }
  const id = newId("c");
  snapshot.doc.connectors.push({
    id,
    from: { objectId: action.fromId, side: action.fromSide ?? "e" },
    to: { objectId: action.toId, side: action.toSide ?? "w" },
    ...(action.join ? { join: action.join } : {}),
    ...(action.label ? { label: action.label } : {}),
  });
  return `add_connector:${id}`;
};

const updateConnector = (
  snapshot: IBoardSnapshot,
  action: Extract<IConnectorAction, { type: "update_connector" }>,
) => {
  const connector = snapshot.doc.connectors.find(
    item => item.id === action.connectorId,
  );
  if (!connector) throw new Error(`Connector ${action.connectorId} not found`);
  if (action.label !== undefined) connector.label = action.label;
  if (action.join !== undefined) connector.join = action.join;
  if (action.start !== undefined) connector.start = action.start;
  if (action.end !== undefined) connector.end = action.end;
  return `update_connector:${action.connectorId}`;
};

const applyConnectorAction = (
  snapshot: IBoardSnapshot,
  action: IConnectorAction,
): string => {
  if (action.type === "add_connector") return addConnector(snapshot, action);
  if (action.type === "delete_connector") {
    snapshot.doc.connectors = snapshot.doc.connectors.filter(
      item => item.id !== action.connectorId,
    );
    return `delete_connector:${action.connectorId}`;
  }
  return updateConnector(snapshot, action);
};

type IStructureAction = Extract<
  IBoardAction,
  { type: "group_objects" | "set_title" }
>;

const applyStructureAction = (
  snapshot: IBoardSnapshot,
  action: IStructureAction,
): string => {
  if (action.type === "set_title") {
    snapshot.doc.title = action.title;
    return "set_title";
  }
  for (const id of action.objectIds) requireObject(snapshot, id);
  snapshot.doc.groups = [
    ...(snapshot.doc.groups ?? []),
    { id: newId("g"), objectIds: [...action.objectIds] },
  ];
  return `group_objects:${action.objectIds.length}`;
};

const ADD_TYPES = new Set(["add_sticky", "add_shape", "add_text"]);
const OBJECT_TYPES = new Set([
  "update_text",
  "move_object",
  "resize_object",
  "delete_object",
  "set_style",
]);
const CONNECTOR_TYPES = new Set([
  "add_connector",
  "update_connector",
  "delete_connector",
]);

export const applyBoardActions = (
  snapshot: IBoardSnapshot,
  actions: readonly IBoardAction[],
): { snapshot: IBoardSnapshot; applied: string[] } => {
  const next = JSON.parse(JSON.stringify(snapshot)) as IBoardSnapshot;
  const applied: string[] = [];
  for (const action of actions) {
    if (ADD_TYPES.has(action.type)) {
      applied.push(`${action.type}:${addObject(next, action as IAddAction)}`);
    } else if (OBJECT_TYPES.has(action.type)) {
      applied.push(applyObjectAction(next, action as IObjectAction));
    } else if (CONNECTOR_TYPES.has(action.type)) {
      applied.push(applyConnectorAction(next, action as IConnectorAction));
    } else {
      applied.push(applyStructureAction(next, action as IStructureAction));
    }
  }
  return { snapshot: next, applied };
};
