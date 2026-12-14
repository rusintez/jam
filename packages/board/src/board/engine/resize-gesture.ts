import type { BoardDoc, Point, Size } from "../model";
import { boundsOf } from "../model";
import { handleCursor } from "./controls";
import {
  adjustResizedObjects,
  resizeGroupLayout,
  resizeImageRect,
} from "./resize";
import type { ResizeHandle } from "./types";

type IResizeState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
  viewport: { zoom: number };
};

export type IResizeGestureDeps = {
  getState: () => IResizeState;
  applyPositions: (positions: Record<string, Point>) => void;
  applyDoc: (doc: BoardDoc) => void;
  pushHistory: () => void;
};

type IResizeListener = (event: PointerEvent) => void;

const bindResizePointer = (handle: ResizeHandle, onMove: IResizeListener) => {
  const previousCursor = document.documentElement.style.cursor;
  const previousSelect = document.documentElement.style.userSelect;
  document.documentElement.style.cursor = handleCursor[handle];
  document.documentElement.style.userSelect = "none";
  const finish = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    document.documentElement.style.cursor = previousCursor;
    document.documentElement.style.userSelect = previousSelect;
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
};

type IImageResizeCtx = {
  deps: IResizeGestureDeps;
  id: string;
  handle: ResizeHandle;
  position: Point;
  size: Size;
  startX: number;
  startY: number;
  pushed: { value: boolean };
};

const moveImageResize = (event: PointerEvent, ctx: IImageResizeCtx) => {
  const zoom = ctx.deps.getState().viewport.zoom || 1;
  const rect = resizeImageRect({
    position: ctx.position,
    size: ctx.size,
    handle: ctx.handle,
    dx: (event.clientX - ctx.startX) / zoom,
    dy: (event.clientY - ctx.startY) / zoom,
  });
  if (!ctx.pushed.value) {
    ctx.deps.pushHistory();
    ctx.pushed.value = true;
  }
  const current = ctx.deps.getState();
  ctx.deps.applyPositions({
    ...current.positions,
    [ctx.id]: { x: rect.x, y: rect.y },
  });
  ctx.deps.applyDoc({
    ...current.doc,
    sizes: {
      ...current.doc.sizes,
      [ctx.id]: { width: rect.width, height: rect.height },
    },
  });
};

export const startResizeImageGesture = (
  id: string,
  handle: ResizeHandle,
  event: PointerEvent,
  deps: IResizeGestureDeps,
) => {
  const state = deps.getState();
  const position = state.positions[id];
  const size = state.doc.sizes[id];
  if (!position || !size) return;
  event.preventDefault();
  event.stopPropagation();
  const ctx: IImageResizeCtx = {
    deps,
    id,
    handle,
    position,
    size,
    startX: event.clientX,
    startY: event.clientY,
    pushed: { value: false },
  };
  bindResizePointer(handle, moveEvent => moveImageResize(moveEvent, ctx));
};

type IGroupItem = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

type IGroupResizeCtx = {
  deps: IResizeGestureDeps;
  handle: ResizeHandle;
  bounds: { x: number; y: number; width: number; height: number };
  items: IGroupItem[];
  startX: number;
  startY: number;
  pushed: { value: boolean };
};

const moveGroupResize = (event: PointerEvent, ctx: IGroupResizeCtx) => {
  const zoom = ctx.deps.getState().viewport.zoom || 1;
  const layout = resizeGroupLayout({
    bounds: ctx.bounds,
    items: ctx.items,
    handle: ctx.handle,
    dx: (event.clientX - ctx.startX) / zoom,
    dy: (event.clientY - ctx.startY) / zoom,
  });
  const stateNow = ctx.deps.getState();
  const positions = { ...stateNow.positions, ...layout.positions };
  const sizes = { ...stateNow.doc.sizes, ...layout.sizes };
  if (!ctx.pushed.value) {
    ctx.deps.pushHistory();
    ctx.pushed.value = true;
  }
  ctx.deps.applyPositions(positions);
  const current = ctx.deps.getState();
  const adjusted = adjustResizedObjects(
    current.doc.objects,
    sizes,
    ctx.items.map(item => item.id),
    layout.handleX,
  );
  ctx.deps.applyDoc({
    ...current.doc,
    sizes: adjusted.sizes,
    objects: adjusted.objects,
  });
};

const groupItems = (state: IResizeState) =>
  state.selected.flatMap(id => {
    const position = state.positions[id];
    const size = state.doc.sizes[id];
    if (!position || !size) return [];
    return [{ id, ...position, ...size }];
  });

export const startResizeSelectGesture = (
  handle: ResizeHandle,
  event: PointerEvent,
  deps: IResizeGestureDeps,
) => {
  const state = deps.getState();
  if (!state.selected.length) return;
  const bounds = boundsOf(state.selected, state.doc, state.positions);
  if (!bounds) return;
  event.preventDefault();
  event.stopPropagation();
  const ctx: IGroupResizeCtx = {
    deps,
    handle,
    bounds: { ...bounds },
    items: groupItems(state),
    startX: event.clientX,
    startY: event.clientY,
    pushed: { value: false },
  };
  bindResizePointer(handle, moveEvent => moveGroupResize(moveEvent, ctx));
};
