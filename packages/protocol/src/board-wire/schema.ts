import { z } from "zod";
import {
  zBoardSnapshot,
  zConnectorJoin,
  zFontSize,
  zTextAlign,
} from "../index";

const zPoint = z.tuple([z.number().finite(), z.number().finite()]);
const zSize = z.tuple([
  z.number().finite().positive(),
  z.number().finite().positive(),
]);
export const zKind = z.enum(["s", "r", "e", "d", "t", "c", "i"]);
const zCode = z.object({
  lang: z.string().min(1).max(40),
  lines: z.number().int().nonnegative(),
  h: z.string().min(1).max(16),
});

export const zObjectAdd = z.tuple([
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
export const zObjectUpdate = z.tuple([
  z.literal("~"),
  z.string(),
  z.record(z.string(), z.unknown()),
]);
export const zObjectRemove = z.tuple([z.literal("-"), z.string()]);
export const zObjectRow = z.union([zObjectAdd, zObjectUpdate, zObjectRemove]);

export const zConnectorAdd = z.tuple([
  z.literal("+"),
  z.string(),
  z.string(),
  z.string(),
  z.string().nullish(),
  zConnectorJoin.nullish(),
]);
export const zConnectorUpdate = z.tuple([
  z.literal("~"),
  z.string(),
  z.record(z.string(), z.unknown()),
]);
const zConnectorRemove = z.tuple([z.literal("-"), z.string()]);
export const zConnectorRow = z.union([
  zConnectorAdd,
  zConnectorUpdate,
  zConnectorRemove,
]);

export const zGroupAdd = z.tuple([
  z.literal("+"),
  z.string(),
  z.array(z.string()).max(5_000),
]);
export const zGroupUpdate = z.tuple([
  z.literal("~"),
  z.string(),
  z.record(z.string(), z.unknown()),
]);
const zGroupRemove = z.tuple([z.literal("-"), z.string()]);
export const zGroupRow = z.union([zGroupAdd, zGroupUpdate, zGroupRemove]);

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
