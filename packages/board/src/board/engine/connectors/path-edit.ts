import type { Point } from "../../model";
import { snap } from "../geometry";
import { doglegEnd, doglegStart, normalizeRoute } from "../routes";

export const snapPathValueFor = (
  raw: number,
  axis: "x" | "y",
  route: Point[],
  exclude: number[],
  zoom: number,
) => {
  const threshold = 6 / (zoom || 1);
  let guideValue: number | null = null;
  let guideDistance = Infinity;
  route.forEach((point, index) => {
    if (exclude.includes(index)) return;
    const candidate = axis === "x" ? point.x : point.y;
    const nextDistance = Math.abs(candidate - raw);
    if (nextDistance <= threshold && nextDistance < guideDistance) {
      guideValue = candidate;
      guideDistance = nextDistance;
    }
  });
  if (guideValue !== null) return { value: guideValue, guide: true };
  return { value: snap(raw), guide: false };
};

type ISegmentDrag = {
  route: Point[];
  index: number;
  horizontal: boolean;
  raw: number;
  zoom: number;
  startNormal: Point;
  endNormal: Point;
};

const offsetSegment = (
  route: Point[],
  index: number,
  horizontal: boolean,
  target: number,
  delta: number,
) => {
  if (index === 0) return doglegStart(route, horizontal, target);
  if (index === route.length - 2) {
    return doglegEnd(route, horizontal, target);
  }
  const next = route.map(point => ({ ...point }));
  if (horizontal) {
    next[index].y += delta;
    next[index + 1].y += delta;
  } else {
    next[index].x += delta;
    next[index + 1].x += delta;
  }
  return next;
};

export const dragPathSegment = ({
  route,
  index,
  horizontal,
  raw,
  zoom,
  startNormal,
  endNormal,
}: ISegmentDrag) => {
  const previous = horizontal ? route[index].y : route[index].x;
  const snapped = snapPathValueFor(
    previous + raw,
    horizontal ? "y" : "x",
    route,
    [index, index + 1],
    zoom,
  );
  const delta = snapped.value - previous;
  if (!delta) return { snapped, delta, route: null };
  const next = offsetSegment(route, index, horizontal, snapped.value, delta);
  return {
    snapped,
    delta,
    route: normalizeRoute(next, startNormal, endNormal),
  };
};

type IJointDrag = {
  route: Point[];
  index: number;
  dx: number;
  dy: number;
  zoom: number;
  startNormal: Point;
  endNormal: Point;
};

const shiftJointX = (next: Point[], index: number, delta: number) => {
  const previous = next[index - 1];
  const joint = next[index];
  const following = next[index + 1];
  const previousVertical = previous.x === joint.x;
  const followingVertical = following.x === joint.x;
  joint.x += delta;
  if (previousVertical && index - 1 > 0) previous.x += delta;
  else if (followingVertical && index + 1 < next.length - 1) {
    following.x += delta;
  }
};

const shiftJointY = (next: Point[], index: number, delta: number) => {
  const previous = next[index - 1];
  const joint = next[index];
  const following = next[index + 1];
  const previousHorizontal = previous.y === joint.y;
  const followingHorizontal = following.y === joint.y;
  joint.y += delta;
  if (previousHorizontal && index - 1 > 0) previous.y += delta;
  else if (followingHorizontal && index + 1 < next.length - 1) {
    following.y += delta;
  }
};

const shiftJoint = (
  next: Point[],
  index: number,
  axis: "x" | "y",
  delta: number,
) => {
  if (axis === "x") shiftJointX(next, index, delta);
  else shiftJointY(next, index, delta);
};

export const dragPathJoint = ({
  route,
  index,
  dx,
  dy,
  zoom,
  startNormal,
  endNormal,
}: IJointDrag) => {
  const axis: "x" | "y" = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
  const previous = axis === "x" ? route[index].x : route[index].y;
  const snapped = snapPathValueFor(
    previous + (axis === "x" ? dx : dy),
    axis,
    route,
    [index],
    zoom,
  );
  const delta = snapped.value - previous;
  if (!delta) return { axis, snapped, delta, route: null };
  const next = route.map(point => ({ ...point }));
  shiftJoint(next, index, axis, delta);
  return {
    axis,
    snapped,
    delta,
    route: normalizeRoute(next, startNormal, endNormal),
  };
};

const routeWithInterior = (route: Point[], interior: Point[]) => [
  route[0],
  ...interior,
  route[route.length - 1],
];

export const jointRemovalRoute = (
  route: Point[],
  index: number,
  startNormal: Point,
  endNormal: Point,
) => {
  if (route.length < 3 || index <= 0 || index >= route.length - 1) return null;
  let interior = route.slice(1, -1);
  const originalCount = interior.length;
  interior = interior.filter((_, itemIndex) => itemIndex !== index - 1);
  let normalized = normalizeRoute(
    routeWithInterior(route, interior),
    startNormal,
    endNormal,
  );
  if (normalized.length - 2 >= originalCount && interior.length) {
    interior = interior.filter(
      (_, itemIndex) => itemIndex !== Math.min(index - 1, interior.length - 1),
    );
    normalized = normalizeRoute(
      routeWithInterior(route, interior),
      startNormal,
      endNormal,
    );
  }
  return normalized;
};

const jointIndexesFor = (
  route: Point[],
  index: number,
  interiorCount: number,
) => {
  if (route.length === 3) return [0];
  if (index === 0) return [0];
  if (index === route.length - 2) return [interiorCount - 1];
  return [index - 1, index];
};

export const segmentRemovalRoute = (
  route: Point[],
  index: number,
  startNormal: Point,
  endNormal: Point,
) => {
  if (route.length < 3 || index < 0 || index >= route.length - 1) return null;
  const original = route.slice(1, -1);
  const jointIndexes = jointIndexesFor(route, index, original.length);
  let best: Point[] | null = null;
  for (const jointIndex of jointIndexes) {
    const interior = original.filter(
      (_, itemIndex) => itemIndex !== jointIndex,
    );
    const normalized = normalizeRoute(
      routeWithInterior(route, interior),
      startNormal,
      endNormal,
    );
    if (!best || normalized.length < best.length) best = normalized;
  }
  return best;
};
