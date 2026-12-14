import type { MoveDraft } from "@ui-sdk/core";
import type { Point } from "../../model";

type IMoveStyleState = {
  moving: MoveDraft | null;
  settling: MoveDraft | null;
  positions: Record<string, Point>;
};

const settledAway = (
  state: IMoveStyleState,
  key: string,
  dragStartPositions: Record<string, Point> | null,
) => {
  if (state.moving || !state.settling || !dragStartPositions) return false;
  const start = dragStartPositions[key];
  const current = state.positions[key];
  return Boolean(
    start && current && (current.x !== start.x || current.y !== start.y),
  );
};

export const selectionMoveStyleFor = (
  state: IMoveStyleState,
  keys: string[],
  dragStartPositions: Record<string, Point> | null,
) => {
  const draft = state.moving ?? state.settling;
  if (!draft || !keys.every(key => draft.keys.includes(key))) return undefined;
  if (keys.some(key => settledAway(state, key, dragStartPositions))) {
    return undefined;
  }
  return `transform:translate(${draft.dx}px,${draft.dy}px)`;
};

export const moveStyleFor = (
  state: IMoveStyleState,
  key: string,
  dragStartPositions: Record<string, Point> | null,
) => {
  const draft = state.moving ?? state.settling;
  if (!draft?.keys.includes(key)) return undefined;
  if (settledAway(state, key, dragStartPositions)) return undefined;
  return `translate:${draft.dx}px ${draft.dy}px;--move-x:${draft.dx}px;--move-y:${draft.dy}px`;
};
