import type { ConnectorSide, Point } from "../model";
import type { Box, GapCandidate } from "./types";

export const SIDES: ConnectorSide[] = ["n", "e", "s", "w"];
export const GRID = 8;
export const snap = (value: number) => Math.round(value / GRID) * GRID;
export const snapUp = (value: number) => Math.ceil(value / GRID) * GRID;
export const overlap = (a1: number, a2: number, b1: number, b2: number) =>
  Math.min(a2, b2) - Math.max(a1, b1);

export const sidePoint = (
  box: { x: number; y: number; width: number; height: number },
  side: ConnectorSide,
): Point => {
  if (side === "n") return { x: box.x + box.width / 2, y: box.y };
  if (side === "s") return { x: box.x + box.width / 2, y: box.y + box.height };
  if (side === "e") return { x: box.x + box.width, y: box.y + box.height / 2 };
  return { x: box.x, y: box.y + box.height / 2 };
};

export const sideNormal = (side: ConnectorSide): Point => {
  if (side === "n") return { x: 0, y: -1 };
  if (side === "s") return { x: 0, y: 1 };
  if (side === "e") return { x: 1, y: 0 };
  return { x: -1, y: 0 };
};

export const curveControls = (
  a: Point,
  b: Point,
  fromNormal: Point,
  toNormal: Point | null,
) => {
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  const bend = Math.max(36, Math.min(180, distance * 0.45));
  return {
    c1: {
      x: a.x + fromNormal.x * bend,
      y: a.y + fromNormal.y * bend,
    },
    c2: toNormal
      ? { x: b.x + toNormal.x * bend, y: b.y + toNormal.y * bend }
      : b,
  };
};

export const roundedPath = (points: Point[], radius = 8) => {
  const last = points[points.length - 1];
  if (points.length < 3) {
    return `M ${points[0].x} ${points[0].y} L ${last.x} ${last.y}`;
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const point = points[index];
    const previous = points[index - 1];
    const next = points[index + 1];
    const inLength = Math.hypot(point.x - previous.x, point.y - previous.y);
    const outLength = Math.hypot(next.x - point.x, next.y - point.y);
    const corner = Math.min(radius, inLength / 2, outLength / 2);
    if (corner < 0.5) {
      d += ` L ${point.x} ${point.y}`;
      continue;
    }
    const startX = point.x + ((previous.x - point.x) / inLength) * corner;
    const startY = point.y + ((previous.y - point.y) / inLength) * corner;
    const endX = point.x + ((next.x - point.x) / outLength) * corner;
    const endY = point.y + ((next.y - point.y) / outLength) * corner;
    d += ` L ${startX} ${startY} Q ${point.x} ${point.y} ${endX} ${endY}`;
  }
  return `${d} L ${last.x} ${last.y}`;
};

export const polylineMidpoint = (points: Point[]) => {
  const segments = points.slice(1).map((point, index) => {
    const previous = points[index];
    return {
      from: previous,
      to: point,
      length: Math.hypot(point.x - previous.x, point.y - previous.y),
    };
  });
  const total = segments.reduce((sum, segment) => sum + segment.length, 0);
  let remaining = total / 2;
  for (const segment of segments) {
    if (remaining <= segment.length && segment.length > 0) {
      const t = remaining / segment.length;
      return {
        x: segment.from.x + (segment.to.x - segment.from.x) * t,
        y: segment.from.y + (segment.to.y - segment.from.y) * t,
      };
    }
    remaining -= segment.length;
  }
  return points[points.length - 1];
};

export const elbowPoints = (
  a: Point,
  b: Point,
  fromNormal: Point,
  toNormal: Point,
) => {
  const stub = 24;
  const a2 = {
    x: a.x + fromNormal.x * stub,
    y: a.y + fromNormal.y * stub,
  };
  const b2 = {
    x: b.x + toNormal.x * stub,
    y: b.y + toNormal.y * stub,
  };
  const fromHorizontal = Math.abs(fromNormal.x) > 0.5;
  const toHorizontal = Math.abs(toNormal.x) > 0.5;
  let points: Point[];
  if (fromHorizontal && toHorizontal) {
    const midX = (a2.x + b2.x) / 2;
    points = [a, a2, { x: midX, y: a2.y }, { x: midX, y: b2.y }, b2, b];
  } else if (!fromHorizontal && !toHorizontal) {
    const midY = (a2.y + b2.y) / 2;
    points = [a, a2, { x: a2.x, y: midY }, { x: b2.x, y: midY }, b2, b];
  } else if (fromHorizontal) {
    points = [a, a2, { x: a2.x, y: b2.y }, b2, b];
  } else {
    points = [a, a2, { x: b2.x, y: a2.y }, b2, b];
  }
  return points.filter(
    (point, index) =>
      index === 0 ||
      Math.hypot(point.x - points[index - 1].x, point.y - points[index - 1].y) >
        0.5,
  );
};

const dedupeRoute = (points: Point[]) => {
  const out: Point[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && last.x === point.x && last.y === point.y) continue;
    out.push({ x: point.x, y: point.y });
  }
  return out;
};

const dropCollinear = (out: Point[]) => {
  let index = 1;
  while (index < out.length - 1) {
    const previous = out[index - 1];
    const point = out[index];
    const next = out[index + 1];
    if (
      (previous.x === point.x && point.x === next.x) ||
      (previous.y === point.y && point.y === next.y)
    ) {
      out.splice(index, 1);
    } else {
      index += 1;
    }
  }
  return out;
};

export const simplifyRoute = (points: Point[]) =>
  dropCollinear(dedupeRoute(points));

export const trimTo = (from: Point, to: Point, amount: number): Point => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length <= 0.001) return { ...from };
  const step = Math.min(amount, length / 2);
  return {
    x: from.x + (dx / length) * step,
    y: from.y + (dy / length) * step,
  };
};

export const curveSamples = (
  a: Point,
  c1: Point,
  c2: Point,
  b: Point,
  steps = 36,
): Point[] =>
  Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const u = 1 - t;
    return {
      x:
        u * u * u * a.x +
        3 * u * u * t * c1.x +
        3 * u * t * t * c2.x +
        t * t * t * b.x,
      y:
        u * u * u * a.y +
        3 * u * u * t * c1.y +
        3 * u * t * t * c2.y +
        t * t * t * b.y,
    };
  });

export const snapAngle = (origin: Point, point: Point): Point => {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return point;
  const step = Math.PI / 4;
  const angle = Math.round(Math.atan2(dy, dx) / step) * step;
  return {
    x: origin.x + Math.cos(angle) * length,
    y: origin.y + Math.sin(angle) * length,
  };
};

const gapTargetsX = (candidate: GapCandidate, proposed: Box) => {
  const { before, after, gap } = candidate;
  const targets: number[] = [];
  if (
    overlap(
      proposed.y,
      proposed.y + proposed.height,
      before.y,
      before.y + before.height,
    ) > 0
  ) {
    targets.push(before.x - gap - proposed.width);
  }
  if (
    overlap(
      proposed.y,
      proposed.y + proposed.height,
      after.y,
      after.y + after.height,
    ) > 0
  ) {
    targets.push(after.x + after.width + gap);
  }
  return targets;
};

const gapTargetsY = (candidate: GapCandidate, proposed: Box) => {
  const { before, after, gap } = candidate;
  const targets: number[] = [];
  if (
    overlap(
      proposed.x,
      proposed.x + proposed.width,
      before.x,
      before.x + before.width,
    ) > 0
  ) {
    targets.push(before.y - gap - proposed.height);
  }
  if (
    overlap(
      proposed.x,
      proposed.x + proposed.width,
      after.x,
      after.x + after.width,
    ) > 0
  ) {
    targets.push(after.y + after.height + gap);
  }
  return targets;
};

const gapTargets = (candidate: GapCandidate, proposed: Box, axis: "x" | "y") =>
  axis === "x"
    ? gapTargetsX(candidate, proposed)
    : gapTargetsY(candidate, proposed);

export const gapDeltaFor = (
  candidate: GapCandidate,
  proposed: Box,
  axis: "x" | "y",
): number | null => {
  const current = axis === "x" ? proposed.x : proposed.y;
  const deltas = gapTargets(candidate, proposed, axis).map(
    target => target - current,
  );
  if (!deltas.length) return null;
  return deltas.reduce((best, delta) =>
    Math.abs(delta) < Math.abs(best) ? delta : best,
  );
};
