import type { Point } from "../model";
import { curveControls, elbowPoints, simplifyRoute, snap } from "./geometry";

export const doglegStart = (
  route: Point[],
  horizontal: boolean,
  target: number,
) => {
  const start = route[0];
  const next = route[1];
  if (horizontal) {
    const direction = Math.sign(next.x - start.x) || 1;
    const stub = Math.min(24, Math.abs(next.x - start.x) / 2);
    const a = {
      x: snap(start.x + direction * stub),
      y: start.y,
    };
    const b = { x: a.x, y: target };
    const c = { x: next.x, y: target };
    return [start, a, b, c, ...route.slice(1)];
  }
  const direction = Math.sign(next.y - start.y) || 1;
  const stub = Math.min(24, Math.abs(next.y - start.y) / 2);
  const a = {
    x: start.x,
    y: snap(start.y + direction * stub),
  };
  const b = { x: target, y: a.y };
  const c = { x: target, y: next.y };
  return [start, a, b, c, ...route.slice(1)];
};

export const doglegEnd = (
  route: Point[],
  horizontal: boolean,
  target: number,
) => {
  const end = route[route.length - 1];
  const previous = route[route.length - 2];
  if (horizontal) {
    const direction = Math.sign(end.x - previous.x) || 1;
    const stub = Math.min(24, Math.abs(end.x - previous.x) / 2);
    const a = { x: previous.x, y: target };
    const b = { x: snap(end.x - direction * stub), y: target };
    const c = { x: b.x, y: end.y };
    return [...route.slice(0, -1), a, b, c, end];
  }
  const direction = Math.sign(end.y - previous.y) || 1;
  const stub = Math.min(24, Math.abs(end.y - previous.y) / 2);
  const a = { x: target, y: previous.y };
  const b = { x: target, y: snap(end.y - direction * stub) };
  const c = { x: end.x, y: b.y };
  return [...route.slice(0, -1), a, b, c, end];
};

export const curvePath = (
  a: Point,
  b: Point,
  fromNormal: Point,
  toNormal: Point | null,
) => {
  const { c1, c2 } = curveControls(a, b, fromNormal, toNormal);
  return `M ${a.x} ${a.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${b.x} ${b.y}`;
};

const addStartStub = (route: Point[], startNormal: Point) => {
  const start = route[0];
  if (startNormal.x !== 0 && route[1].y !== start.y) {
    route.splice(1, 0, { x: start.x + startNormal.x * 24, y: start.y });
  } else if (startNormal.y !== 0 && route[1].x !== start.x) {
    route.splice(1, 0, { x: start.x, y: start.y + startNormal.y * 24 });
  }
};

const addEndStub = (route: Point[], endNormal: Point) => {
  const end = route[route.length - 1];
  const lastIndex = route.length - 1;
  if (endNormal.x !== 0 && route[lastIndex - 1].y !== end.y) {
    route.splice(lastIndex, 0, { x: end.x + endNormal.x * 24, y: end.y });
  } else if (endNormal.y !== 0 && route[lastIndex - 1].x !== end.x) {
    route.splice(lastIndex, 0, { x: end.x, y: end.y + endNormal.y * 24 });
  }
};

const orthogonalize = (route: Point[], startNormal: Point) => {
  const out: Point[] = [route[0]];
  for (let index = 1; index < route.length; index += 1) {
    const point = route[index];
    const previous = out[out.length - 1];
    if (previous.x !== point.x && previous.y !== point.y) {
      const before = out[out.length - 2];
      const horizontal = before ? before.y === previous.y : startNormal.x !== 0;
      out.push(
        horizontal
          ? { x: point.x, y: previous.y }
          : { x: previous.x, y: point.y },
      );
    }
    out.push(point);
  }
  return out;
};

export const normalizeRoute = (
  input: Point[],
  startNormal: Point,
  endNormal: Point,
) => {
  if (input.length < 2) return input;
  const route = input.map(point => ({ ...point }));
  addStartStub(route, startNormal);
  addEndStub(route, endNormal);
  return simplifyRoute(orthogonalize(route, startNormal));
};

export const customElbowRoute = (
  start: Point,
  end: Point,
  startNormal: Point,
  endNormal: Point,
  waypoints: Point[] | undefined,
) => {
  const base =
    waypoints === undefined
      ? [
          start,
          ...elbowPoints(start, end, startNormal, endNormal).slice(1, -1),
          end,
        ]
      : [start, ...waypoints, end];
  return normalizeRoute(base, startNormal, endNormal);
};
