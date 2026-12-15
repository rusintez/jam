import type { ObjectKind, Point, Tool } from "../model";
import { toolKind } from "./controls";
import type { ITouchState } from "./touch-state";

type IFrameState = { tool: Tool };

export type IFramePointerDeps = {
  getState: () => IFrameState;
  touch: ITouchState;
  startCreate: (kind: ObjectKind, event: PointerEvent) => void;
  clearSelection: () => void;
  viewport: { pointerdown: (event: PointerEvent) => void };
  lasso: { pointerdown: (event: PointerEvent, el: HTMLElement) => void };
  addObject: (kind: ObjectKind, at: Point) => void;
  toCanvas: (clientX: number, clientY: number) => Point;
};

const isShapeTool = (tool: Tool) =>
  tool === "rect" ||
  tool === "ellipse" ||
  tool === "diamond" ||
  tool === "section";

const blurEditable = () => {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.isContentEditable) active.blur();
};

const groundSelect = (
  event: PointerEvent,
  el: HTMLElement,
  deps: IFramePointerDeps,
) => {
  if (!event.shiftKey && !event.metaKey && !event.ctrlKey) {
    blurEditable();
    deps.clearSelection();
  }
  el.focus({ preventScroll: true });
};

const touchFrame = (
  event: PointerEvent,
  el: HTMLElement,
  deps: IFramePointerDeps,
) => {
  deps.touch.lastTap = null;
  if (!event.isPrimary) {
    if (deps.touch.panMode) deps.viewport.pointerdown(event);
    return;
  }
  deps.touch.panMode = true;
  groundSelect(event, el, deps);
  deps.viewport.pointerdown(event);
};

const selectFrame = (
  event: PointerEvent,
  el: HTMLElement,
  deps: IFramePointerDeps,
) => {
  if (event.pointerType !== "mouse") {
    touchFrame(event, el, deps);
    return;
  }
  groundSelect(event, el, deps);
  deps.lasso.pointerdown(event, el);
};

export const framePointerDown = (
  event: PointerEvent,
  el: HTMLElement,
  deps: IFramePointerDeps,
) => {
  if (event.button !== 0) return;
  const { tool } = deps.getState();
  if (tool === "hand") {
    deps.viewport.pointerdown(event);
    return;
  }
  if (isShapeTool(tool)) {
    deps.startCreate(tool as ObjectKind, event);
    return;
  }
  if (tool === "select") selectFrame(event, el, deps);
};

export const canvasClick = (event: MouseEvent, deps: IFramePointerDeps) => {
  const { tool } = deps.getState();
  if (tool === "select") {
    if (!event.shiftKey) deps.clearSelection();
    return;
  }
  if (isShapeTool(tool)) return;
  const kind = toolKind(tool);
  if (!kind) return;
  deps.addObject(kind, deps.toCanvas(event.clientX, event.clientY));
};
