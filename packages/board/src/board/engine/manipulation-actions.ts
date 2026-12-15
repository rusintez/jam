import type { BoardDoc, Point } from "../model";
import { suppressNextClick } from "./dom";
import type { IResizeGestureDeps } from "./resize-gesture";
import {
  startResizeImageGesture,
  startResizeSelectGesture,
} from "./resize-gesture";
import { startSectionMoveGesture } from "./section-gesture";
import { nudgePatch } from "./selection/ops";
import type { ResizeHandle } from "./types";

type IManipulationState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
  viewport: { zoom: number };
};

export type IManipulationHost = {
  getState: () => IManipulationState;
  setValue: (key: string, value: unknown, reason: string) => void;
  pushHistory: () => void;
  getZoom: () => number;
};

const resizeDeps = (host: IManipulationHost): IResizeGestureDeps => ({
  getState: host.getState,
  applyPositions: positions => host.setValue("positions", positions, "resize"),
  applyDoc: doc => host.setValue("doc", doc, "resize"),
  pushHistory: host.pushHistory,
});

const resizeImage = (host: IManipulationHost) => {
  const deps = resizeDeps(host);
  return (id: string, handle: ResizeHandle, event: PointerEvent) =>
    startResizeImageGesture(id, handle, event, deps);
};

const resizeSelect = (host: IManipulationHost) => {
  const deps = resizeDeps(host);
  const image = resizeImage(host);
  return (handle: ResizeHandle, event: PointerEvent) => {
    const current = host.getState();
    if (current.selected.length === 1) {
      const id = current.selected[0];
      if (current.doc.objects[id]?.kind === "image") {
        image(id, handle, event);
        return;
      }
    }
    startResizeSelectGesture(handle, event, deps);
  };
};

const beginSectionMove = (host: IManipulationHost) => {
  return (event: PointerEvent, id: string) =>
    startSectionMoveGesture(event, id, {
      getState: host.getState,
      getZoom: host.getZoom,
      setSelected: ids => host.setValue("selected", ids, "select"),
      setPositions: positions => host.setValue("positions", positions, "move"),
      pushHistory: host.pushHistory,
      suppressNextClick,
    });
};

const nudge = (host: IManipulationHost) => {
  return (key: string, dx: number, dy: number) => {
    const patch = nudgePatch(host.getState(), key, dx, dy);
    host.pushHistory();
    if (patch.selectKey) {
      host.setValue("selected", [key], "move-key");
    }
    host.setValue("positions", patch.positions, "move-key");
  };
};

export const createManipulationActions = (host: IManipulationHost) => ({
  resizeSelect: resizeSelect(host),
  beginSectionMove: beginSectionMove(host),
  nudge: nudge(host),
});
