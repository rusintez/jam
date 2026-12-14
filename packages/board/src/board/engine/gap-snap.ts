import { boundsOf, type Point } from "../model";
import { gapDeltaFor } from "./geometry";
import type { Box, GapCandidate, GapGuide } from "./types";

type IGapState = {
  doc: Parameters<typeof boundsOf>[1];
  positions: Record<string, Point>;
};

const xCandidates = (a: Box, b: Box): GapCandidate[] => {
  const yOverlap =
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (yOverlap <= 0) return [];
  const y = Math.max(a.y, b.y) + yOverlap / 2;
  if (a.x + a.width <= b.x) {
    return [
      {
        axis: "x",
        gap: b.x - (a.x + a.width),
        x1: a.x + a.width,
        y1: y,
        x2: b.x,
        y2: y,
        before: a,
        after: b,
      },
    ];
  }
  if (b.x + b.width <= a.x) {
    return [
      {
        axis: "x",
        gap: a.x - (b.x + b.width),
        x1: b.x + b.width,
        y1: y,
        x2: a.x,
        y2: y,
        before: b,
        after: a,
      },
    ];
  }
  return [];
};

const yCandidates = (a: Box, b: Box): GapCandidate[] => {
  const xOverlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  if (xOverlap <= 0) return [];
  const x = Math.max(a.x, b.x) + xOverlap / 2;
  if (a.y + a.height <= b.y) {
    return [
      {
        axis: "y",
        gap: b.y - (a.y + a.height),
        x1: x,
        y1: a.y + a.height,
        x2: x,
        y2: b.y,
        before: a,
        after: b,
      },
    ];
  }
  if (b.y + b.height <= a.y) {
    return [
      {
        axis: "y",
        gap: a.y - (b.y + b.height),
        x1: x,
        y1: b.y + b.height,
        x2: x,
        y2: a.y,
        before: b,
        after: a,
      },
    ];
  }
  return [];
};

const gapCandidates = (state: IGapState, keys: string[]) => {
  const boxes: Box[] = [];
  for (const id of state.doc.order) {
    if (keys.includes(id)) continue;
    const box = boundsOf([id], state.doc, state.positions);
    if (box) boxes.push(box);
  }
  const candidates: GapCandidate[] = [];
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      candidates.push(...xCandidates(boxes[i], boxes[j]));
      candidates.push(...yCandidates(boxes[i], boxes[j]));
    }
  }
  return candidates;
};

const guideOf = ({ axis, gap, x1, y1, x2, y2 }: GapCandidate): GapGuide => ({
  axis,
  gap,
  x1,
  y1,
  x2,
  y2,
});

export const gapSnapFor = (
  state: IGapState,
  keys: string[],
  proposed: Box,
  threshold: number,
  axis: "x" | "y",
): { delta: number; guides: GapGuide[] } | null => {
  const candidates = gapCandidates(state, keys).filter(
    candidate => candidate.axis === axis,
  );
  let best: { delta: number; gap: number } | null = null;
  for (const candidate of candidates) {
    const delta = gapDeltaFor(candidate, proposed, axis);
    if (delta === null || Math.abs(delta) > threshold) continue;
    if (!best || Math.abs(delta) < Math.abs(best.delta)) {
      best = { delta, gap: candidate.gap };
    }
  }
  if (!best) return null;
  const guides = candidates
    .filter(candidate => Math.abs(candidate.gap - best!.gap) < 0.5)
    .map(guideOf);
  return { delta: best.delta, guides };
};
