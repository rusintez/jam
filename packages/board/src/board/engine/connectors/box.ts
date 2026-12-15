import type { Point } from "../../model";
import type { Box } from "../types";
import type { IConnectorState } from "./geometry";

const activeOffset = (state: IConnectorState, id: string) => {
  const active = state.moving ?? state.settling;
  return active && active.keys.includes(id) ? active : null;
};

const movedFrom = (position: Point | undefined, start: Point | undefined) =>
  Boolean(
    start && position && (position.x !== start.x || position.y !== start.y),
  );

const settledOffset = (
  state: IConnectorState,
  id: string,
  starts: Record<string, Point> | null,
  offset: ReturnType<typeof activeOffset>,
) => {
  if (state.moving || !state.settling || !offset || !starts) return offset;
  return movedFrom(state.positions[id], starts[id]) ? null : offset;
};

export const connectorBoxOf = (
  state: IConnectorState,
  id: string,
  starts: Record<string, Point> | null,
): Box | null => {
  const position = state.positions[id];
  const size = state.doc.sizes[id];
  if (!position || !size) return null;
  const offset = settledOffset(state, id, starts, activeOffset(state, id));
  return {
    x: position.x + (offset?.dx ?? 0),
    y: position.y + (offset?.dy ?? 0),
    width: size.width,
    height: size.height,
  };
};
