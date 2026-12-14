import { boundsOf, type BoardDoc, type Point } from "../../model";
import { snap } from "../geometry";
import { gapSnapFor } from "../gap-snap";
import type { GapGuide } from "../types";

type IMoveSnapState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  viewport: { zoom: number };
  guides: { x: number | null; y: number | null } | null;
  gapGuides: GapGuide[];
};

export type IMoveSnapInput = {
  state: IMoveSnapState;
  keys: string[];
  dx: number;
  dy: number;
  center: Point;
  shiftHeld: boolean;
};

export type IMoveSnapResult = {
  dx: number;
  dy: number;
  guides: { x: number | null; y: number | null } | null;
  gapGuides: GapGuide[];
};

const nearestSnap = (targets: number[], lines: number[], threshold: number) => {
  let best: { delta: number; guide: number } | null = null;
  for (const target of targets) {
    for (const line of lines) {
      const delta = target - line;
      if (
        Math.abs(delta) <= threshold &&
        (!best || Math.abs(delta) < Math.abs(best.delta))
      ) {
        best = { delta, guide: target };
      }
    }
  }
  return best;
};

const alignmentTargets = (
  state: IMoveSnapState,
  keys: string[],
  center: Point,
) => {
  const targetX: number[] = [center.x];
  const targetY: number[] = [center.y];
  for (const id of state.doc.order) {
    if (keys.includes(id)) continue;
    const bounds = boundsOf([id], state.doc, state.positions);
    if (!bounds) continue;
    targetX.push(
      bounds.x,
      bounds.x + bounds.width / 2,
      bounds.x + bounds.width,
    );
    targetY.push(
      bounds.y,
      bounds.y + bounds.height / 2,
      bounds.y + bounds.height,
    );
  }
  return { targetX, targetY };
};

type AxisSnap = {
  value: number;
  guide: number | null;
  gapGuides: GapGuide[];
};

const gapWins = (
  best: { delta: number; guide: number } | null,
  gap: { delta: number; guides: GapGuide[] } | null,
) =>
  gap !== null &&
  (best === null || Math.abs(gap.delta) <= Math.abs(best.delta));

const axisValue = (
  activeGap: { delta: number } | null,
  best: { delta: number } | null,
  rawDelta: number,
  snapped: number,
) =>
  activeGap
    ? rawDelta + activeGap.delta
    : best
      ? rawDelta + best.delta
      : snapped;

const axisSnap = (
  axis: "x" | "y",
  best: { delta: number; guide: number } | null,
  gap: { delta: number; guides: GapGuide[] } | null,
  first: Point,
  rawDelta: number,
): AxisSnap => {
  const activeGap = gapWins(best, gap) ? gap : null;
  const current = axis === "x" ? first.x : first.y;
  const snapped = snap(current + rawDelta) - current;
  return {
    value: axisValue(activeGap, best, rawDelta, snapped),
    guide: activeGap ? null : (best?.guide ?? null),
    gapGuides: activeGap ? activeGap.guides : [],
  };
};

const buildSnap = (
  state: IMoveSnapState,
  keys: string[],
  dx: number,
  dy: number,
  center: Point,
) => {
  const first = state.positions[keys[0]];
  const moving = boundsOf(keys, state.doc, state.positions);
  if (!first || !moving) return null;
  const threshold = 6 / (state.viewport.zoom || 1);
  const proposed = {
    x: moving.x + dx,
    y: moving.y + dy,
    width: moving.width,
    height: moving.height,
  };
  const { targetX, targetY } = alignmentTargets(state, keys, center);
  const movingX = [
    proposed.x,
    proposed.x + proposed.width / 2,
    proposed.x + proposed.width,
  ];
  const movingY = [
    proposed.y,
    proposed.y + proposed.height / 2,
    proposed.y + proposed.height,
  ];
  const x = axisSnap(
    "x",
    nearestSnap(targetX, movingX, threshold),
    gapSnapFor(state, keys, proposed, threshold, "x"),
    first,
    dx,
  );
  const y = axisSnap(
    "y",
    nearestSnap(targetY, movingY, threshold),
    gapSnapFor(state, keys, proposed, threshold, "y"),
    first,
    dy,
  );
  return { x, y };
};

export const computeMoveSnap = ({
  state,
  keys,
  dx,
  dy,
  center,
  shiftHeld,
}: IMoveSnapInput): IMoveSnapResult => {
  const snapped = buildSnap(state, keys, dx, dy, center);
  if (!snapped) return { dx, dy, guides: null, gapGuides: [] };
  const result: IMoveSnapResult = {
    dx: snapped.x.value,
    dy: snapped.y.value,
    guides: normalizeGuides({ x: snapped.x.guide, y: snapped.y.guide }),
    gapGuides: [...snapped.x.gapGuides, ...snapped.y.gapGuides],
  };
  if (shiftHeld) {
    if (Math.abs(result.dx) >= Math.abs(result.dy)) result.dy = 0;
    else result.dx = 0;
  }
  return result;
};

const normalizeGuides = (
  guides: { x: number | null; y: number | null } | null,
) => (guides && (guides.x !== null || guides.y !== null) ? guides : null);
