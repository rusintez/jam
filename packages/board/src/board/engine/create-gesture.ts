import { MIN_SIZE, type ObjectKind, type Point } from "../model";
import type { CreateDraft } from "./types";
import { snap } from "./geometry";

type ICreateInput = {
  kind: ObjectKind;
  start: Point;
  point: Point;
  shiftKey: boolean;
};

const isSquareKind = (kind: ObjectKind) =>
  kind === "rect" || kind === "ellipse" || kind === "diamond";

export const createDraftBounds = ({
  kind,
  start,
  point,
  shiftKey,
}: ICreateInput) => {
  const minWidth = snap(MIN_SIZE[kind].width);
  const minHeight = snap(MIN_SIZE[kind].height);
  const rawWidth = Math.max(minWidth, snap(Math.abs(point.x - start.x)));
  const rawHeight = Math.max(minHeight, snap(Math.abs(point.y - start.y)));
  const equal = shiftKey && isSquareKind(kind);
  const size = Math.max(rawWidth, rawHeight);
  const width = equal ? size : rawWidth;
  const height = equal ? size : rawHeight;
  const x = snap(
    equal
      ? point.x < start.x
        ? start.x - size
        : start.x
      : Math.min(start.x, point.x),
  );
  const y = snap(
    equal
      ? point.y < start.y
        ? start.y - size
        : start.y
      : Math.min(start.y, point.y),
  );
  return { x, y, width, height };
};

type ICreateState = { creating: CreateDraft | null };

export type ICreateGestureDeps = {
  getState: () => ICreateState;
  toCanvas: (clientX: number, clientY: number) => Point;
  setCreating: (draft: CreateDraft | null) => void;
  addObject: (
    kind: ObjectKind,
    at?: Point,
    bounds?: { x: number; y: number; width: number; height: number },
  ) => void;
  suppressNextClick: () => void;
  setStop: (cleanup: (() => void) | null) => void;
};

const noop = () => undefined;

const completeCreate = (
  kind: ObjectKind,
  start: Point,
  moved: boolean,
  deps: ICreateGestureDeps,
) => {
  const draft = deps.getState().creating;
  if (moved && draft) deps.addObject(kind, undefined, draft);
  else deps.addObject(kind, start);
  if (deps.getState().creating) deps.setCreating(null);
  deps.suppressNextClick();
};

const cancelCreateGesture = (cleanup: () => void, deps: ICreateGestureDeps) => {
  cleanup();
  if (deps.getState().creating) deps.setCreating(null);
};

export const startCreateGesture = (
  kind: ObjectKind,
  event: PointerEvent,
  deps: ICreateGestureDeps,
) => {
  event.preventDefault();
  const start = deps.toCanvas(event.clientX, event.clientY);
  const startX = event.clientX;
  const startY = event.clientY;
  let moved = false;
  let onMove: (event: PointerEvent) => void = noop;
  let finish: () => void = noop;
  let cancel: () => void = noop;
  const cleanup = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", cancel);
    deps.setStop(null);
  };
  onMove = moveEvent => {
    if (
      !moved &&
      Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) <= 4
    ) {
      return;
    }
    moved = true;
    const point = deps.toCanvas(moveEvent.clientX, moveEvent.clientY);
    deps.setCreating({
      kind,
      ...createDraftBounds({
        kind,
        start,
        point,
        shiftKey: moveEvent.shiftKey,
      }),
    });
  };
  finish = () => {
    cleanup();
    completeCreate(kind, start, moved, deps);
  };
  cancel = () => cancelCreateGesture(cleanup, deps);
  deps.setStop(cleanup);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", cancel);
};
