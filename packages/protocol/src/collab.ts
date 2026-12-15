import { z } from "zod";
import {
  zBoardObject,
  zBoardSnapshot,
  zConnector,
  zPoint,
  zSize,
} from "./board";

export const zNodeUpsertOp = z.object({
  type: z.literal("node.upsert"),
  id: z.string().min(1).max(120),
  object: zBoardObject,
  size: zSize,
  position: zPoint,
  rev: z.number().int().nonnegative(),
});

export const zNodeDeleteOp = z.object({
  type: z.literal("node.delete"),
  id: z.string().min(1).max(120),
  rev: z.number().int().nonnegative(),
});

export const zConnectorUpsertOp = z.object({
  type: z.literal("connector.upsert"),
  id: z.string().min(1).max(120),
  connector: zConnector,
  rev: z.number().int().nonnegative(),
});

export const zConnectorDeleteOp = z.object({
  type: z.literal("connector.delete"),
  id: z.string().min(1).max(120),
  rev: z.number().int().nonnegative(),
});

export const zOrderOp = z.object({
  type: z.literal("order.set"),
  order: z.array(z.string().min(1).max(120)).max(5_000),
});

export const zTitleOp = z.object({
  type: z.literal("title.set"),
  title: z.string().trim().min(1).max(200),
});

export const zDocOp = z.discriminatedUnion("type", [
  zNodeUpsertOp,
  zNodeDeleteOp,
  zConnectorUpsertOp,
  zConnectorDeleteOp,
  zOrderOp,
  zTitleOp,
]);

export const zClientMessage = z.discriminatedUnion("t", [
  z.object({
    t: z.literal("hello"),
    docId: z.string().min(1),
    clientId: z.string().min(1).max(120),
    lastSeq: z.number().int().nonnegative().optional(),
  }),
  z.object({
    t: z.literal("op"),
    opId: z.string().min(1).max(120),
    baseSeq: z.number().int().nonnegative(),
    op: zDocOp,
  }),
  z.object({
    t: z.literal("presence"),
    cursor: zPoint.optional(),
    editing: z.string().max(120).nullable().optional(),
    selection: z.array(z.string()).max(5_000).optional(),
  }),
  z.object({ t: z.literal("ping") }),
]);

export const zPresenceUser = z.object({
  clientId: z.string(),
  userId: z.string().optional(),
  name: z.string(),
  color: z.string().optional(),
  picture: z.string().optional(),
  cursor: zPoint.optional(),
  selection: z.array(z.string()).optional(),
});

export const zCursorMessage = z.object({
  t: z.literal("cursor"),
  clientId: z.string(),
  name: z.string(),
  color: z.string().optional(),
  cursor: zPoint,
  editing: z.string().max(120).nullable().optional(),
});

export const zServerMessage = z.discriminatedUnion("t", [
  z.object({
    t: z.literal("welcome"),
    rev: z.number().int().nonnegative(),
    snapshot: zBoardSnapshot.nullable(),
  }),
  z.object({
    t: z.literal("op"),
    seq: z.number().int().nonnegative(),
    clientId: z.string(),
    op: zDocOp,
  }),
  z.object({
    t: z.literal("ack"),
    opId: z.string(),
    seq: z.number().int().nonnegative(),
  }),
  z.object({
    t: z.literal("presence"),
    users: z.array(zPresenceUser),
  }),
  zCursorMessage,
  z.object({
    t: z.literal("error"),
    code: z.string(),
    message: z.string(),
  }),
  z.object({ t: z.literal("pong") }),
]);

export type IDocOp = z.infer<typeof zDocOp>;
export type IClientMessage = z.infer<typeof zClientMessage>;
export type IServerMessage = z.infer<typeof zServerMessage>;
export type IPresenceUser = z.infer<typeof zPresenceUser>;
export type ICursorMessage = z.infer<typeof zCursorMessage>;
