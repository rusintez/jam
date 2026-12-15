import type { ObjectKind, Point, Tool } from "../model";
import { startCreateGesture, type ICreateGestureDeps } from "./create-gesture";
import {
  canvasClick as canvasClickFor,
  framePointerDown as framePointerDownFor,
  type IFramePointerDeps,
} from "./frame-pointer";
import { suppressNextClick } from "./dom";
import type { CreateDraft } from "./types";
import type { ITouchState } from "./touch-state";

type ICreateState = { tool: Tool; creating: CreateDraft | null };

export type ICreateHost = {
  getState: () => ICreateState;
  touch: ITouchState;
  setValue: (key: string, value: unknown, reason: string) => void;
  viewportPointerDown: (event: PointerEvent) => void;
  lassoPointerDown: (event: PointerEvent, el: HTMLElement) => void;
  toCanvas: (clientX: number, clientY: number) => Point;
  addObject: (
    kind: ObjectKind,
    at?: Point,
    bounds?: { x: number; y: number; width: number; height: number },
  ) => void;
  clearSelection: () => void;
};

export const createCreateInteractions = (host: ICreateHost) => {
  let stopCreate: (() => void) | null = null;

  const cancelCreate = () => {
    stopCreate?.();
    stopCreate = null;
    if (host.getState().creating) {
      host.setValue("creating", null, "create");
    }
  };

  const startCreate = (kind: ObjectKind, event: PointerEvent) => {
    const deps: ICreateGestureDeps = {
      getState: host.getState,
      toCanvas: host.toCanvas,
      setCreating: draft => host.setValue("creating", draft, "create"),
      addObject: (createdKind, at, bounds) =>
        host.addObject(createdKind, at, bounds),
      suppressNextClick,
      setStop: cleanup => {
        stopCreate = cleanup;
      },
    };
    startCreateGesture(kind, event, deps);
  };

  const frameDeps = (): IFramePointerDeps => ({
    getState: host.getState,
    touch: host.touch,
    startCreate,
    clearSelection: host.clearSelection,
    viewport: { pointerdown: host.viewportPointerDown },
    lasso: { pointerdown: host.lassoPointerDown },
    addObject: (kind, at) => host.addObject(kind, at),
    toCanvas: host.toCanvas,
  });

  return {
    cancelCreate,
    canvasClick: (event: MouseEvent) => canvasClickFor(event, frameDeps()),
    framePointerDown: (event: PointerEvent, el: HTMLElement) =>
      framePointerDownFor(event, el, frameDeps()),
  };
};
