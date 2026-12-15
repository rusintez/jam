import { zBoardSnapshot } from "../index";
import { zBoardWire } from "./schema";
import type { BoardSnapshot, BoardWire } from "./schema";
import { objectRows } from "./object-rows";
import { connectorRows, groupRows } from "./connector-group-rows";
import { baseRevision, previousSnapshot, titleDelta } from "./revision";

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
