import type { Connector, Point } from "../model";
import { sideNormal } from "./geometry";
import type { IConnectorState } from "./connector-geometry";
import { dragPathJoint, dragPathSegment } from "./path-edit";

type IPathSnap = { axis: "x" | "y"; value: number };

type IPathState = IConnectorState & {
  viewport: { zoom: number };
  pathSnap: IPathSnap | null;
};

export type IPathGestureDeps = {
  getState: () => IPathState;
  getRoute: (state: IConnectorState, id: string) => Point[];
  setPathSnap: (snap: IPathSnap | null) => void;
  applyWaypoints: (id: string, route: Point[]) => void;
  pushHistory: () => void;
  toCanvas: (clientX: number, clientY: number) => Point;
  suppressNextClick: () => void;
  setStop: (cleanup: (() => void) | null) => void;
};

const noop = () => undefined;

type IPathDrag = {
  deps: IPathGestureDeps;
  id: string;
  original: Point[];
  startPoint: Point;
  startNormal: Point;
  endNormal: Point;
  pushed: { value: boolean };
};

type ISegmentDragCtx = IPathDrag & {
  index: number;
  horizontal: boolean;
};

type IJointDragCtx = IPathDrag & {
  index: number;
};

const finishPathDrag = (cleanup: () => void, drag: IPathDrag) => {
  cleanup();
  if (drag.pushed.value) drag.deps.suppressNextClick();
  if (drag.deps.getState().pathSnap) drag.deps.setPathSnap(null);
};

type IPathResult = {
  delta: number;
  snapped: { guide: boolean; value: number };
  route: Point[] | null;
};

const applyPathResult = (
  result: IPathResult,
  axis: "x" | "y",
  drag: IPathDrag,
) => {
  const deps = drag.deps;
  if (!result.delta) {
    if (deps.getState().pathSnap) deps.setPathSnap(null);
    return;
  }
  if (!drag.pushed.value) {
    deps.pushHistory();
    drag.pushed.value = true;
  }
  deps.setPathSnap(
    result.snapped.guide ? { axis, value: result.snapped.value } : null,
  );
  if (result.route) deps.applyWaypoints(drag.id, result.route);
};

const segmentMove = (event: PointerEvent, ctx: ISegmentDragCtx) => {
  const point = ctx.deps.toCanvas(event.clientX, event.clientY);
  const raw = ctx.horizontal
    ? point.y - ctx.startPoint.y
    : point.x - ctx.startPoint.x;
  const result = dragPathSegment({
    route: ctx.original,
    index: ctx.index,
    horizontal: ctx.horizontal,
    raw,
    zoom: ctx.deps.getState().viewport.zoom || 1,
    startNormal: ctx.startNormal,
    endNormal: ctx.endNormal,
  });
  applyPathResult(result, ctx.horizontal ? "y" : "x", ctx);
};

const jointMove = (event: PointerEvent, ctx: IJointDragCtx) => {
  const point = ctx.deps.toCanvas(event.clientX, event.clientY);
  const result = dragPathJoint({
    route: ctx.original,
    index: ctx.index,
    dx: point.x - ctx.startPoint.x,
    dy: point.y - ctx.startPoint.y,
    zoom: ctx.deps.getState().viewport.zoom || 1,
    startNormal: ctx.startNormal,
    endNormal: ctx.endNormal,
  });
  applyPathResult(result, result.axis, ctx);
};

const connectorFor = (id: string, state: IPathState): Connector | undefined =>
  state.doc.connectors.find(item => item.id === id);

const beginPathDrag = (
  drag: IPathDrag,
  move: (event: PointerEvent) => void,
) => {
  let onMove: (event: PointerEvent) => void = noop;
  const cleanup = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    drag.deps.setStop(null);
  };
  const finish = () => finishPathDrag(cleanup, drag);
  onMove = move;
  drag.deps.setStop(cleanup);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
};

export const startPathSegmentGesture = (
  id: string,
  index: number,
  event: PointerEvent,
  deps: IPathGestureDeps,
) => {
  const state = deps.getState();
  const connector = connectorFor(id, state);
  const route = deps.getRoute(state, id);
  if (!connector || route.length < 2) return;
  if (index < 0 || index >= route.length - 1) return;
  event.preventDefault();
  event.stopPropagation();
  const original = route.map(point => ({ ...point }));
  const drag: IPathDrag = {
    deps,
    id,
    original,
    startPoint: deps.toCanvas(event.clientX, event.clientY),
    startNormal: sideNormal(connector.from.side),
    endNormal: sideNormal(connector.to.side),
    pushed: { value: false },
  };
  const ctx: ISegmentDragCtx = {
    ...drag,
    index,
    horizontal: original[index].y === original[index + 1].y,
  };
  beginPathDrag(drag, moveEvent => segmentMove(moveEvent, ctx));
};

export const startPathJointGesture = (
  id: string,
  index: number,
  event: PointerEvent,
  deps: IPathGestureDeps,
) => {
  const state = deps.getState();
  const connector = connectorFor(id, state);
  const route = deps.getRoute(state, id);
  if (!connector || route.length < 3) return;
  if (index <= 0 || index >= route.length - 1) return;
  event.preventDefault();
  event.stopPropagation();
  const drag: IPathDrag = {
    deps,
    id,
    original: route.map(point => ({ ...point })),
    startPoint: deps.toCanvas(event.clientX, event.clientY),
    startNormal: sideNormal(connector.from.side),
    endNormal: sideNormal(connector.to.side),
    pushed: { value: false },
  };
  const ctx: IJointDragCtx = { ...drag, index };
  beginPathDrag(drag, moveEvent => jointMove(moveEvent, ctx));
};
