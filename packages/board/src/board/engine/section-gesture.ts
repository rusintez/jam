import type { BoardDoc, Point } from "../model";
import { sectionContents } from "../section";
import { snap } from "./geometry";

type ISectionState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
};

export type ISectionGestureDeps = {
  getState: () => ISectionState;
  getZoom: () => number;
  setSelected: (ids: string[]) => void;
  setPositions: (positions: Record<string, Point>) => void;
  pushHistory: () => void;
  suppressNextClick: () => void;
};

const noop = () => undefined;

const moveSection = (
  event: PointerEvent,
  id: string,
  origin: Point,
  starts: Record<string, Point>,
  ids: string[],
  deps: ISectionGestureDeps,
  state: { moved: boolean; startX: number; startY: number },
) => {
  if (
    !state.moved &&
    Math.hypot(event.clientX - state.startX, event.clientY - state.startY) < 4
  ) {
    return;
  }
  if (!state.moved) {
    deps.pushHistory();
    state.moved = true;
  }
  const zoom = deps.getZoom() || 1;
  const x = snap(origin.x + (event.clientX - state.startX) / zoom);
  const y = snap(origin.y + (event.clientY - state.startY) / zoom);
  const dx = x - origin.x;
  const dy = y - origin.y;
  const positions = { ...deps.getState().positions };
  for (const item of ids) {
    const start = starts[item];
    if (!start) continue;
    positions[item] = { x: start.x + dx, y: start.y + dy };
  }
  deps.setPositions(positions);
  void id;
};

export const startSectionMoveGesture = (
  event: PointerEvent,
  id: string,
  deps: ISectionGestureDeps,
) => {
  const state = deps.getState();
  const object = state.doc.objects[id];
  const origin = state.positions[id];
  const size = state.doc.sizes[id];
  if (!object || object.locked || !origin || !size) return;
  event.preventDefault();
  event.stopPropagation();
  const ids = [
    id,
    ...sectionContents(id, state.doc, state.positions).filter(
      item => !state.doc.objects[item]?.locked,
    ),
  ];
  const starts = Object.fromEntries(
    ids.map(item => [item, { ...state.positions[item]! }]),
  );
  const moveState = {
    moved: false,
    startX: event.clientX,
    startY: event.clientY,
  };
  let onMove: (event: PointerEvent) => void = noop;
  let finish: () => void = noop;
  const cleanup = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", cleanup);
  };
  onMove = moveEvent =>
    moveSection(moveEvent, id, origin, starts, ids, deps, moveState);
  finish = () => {
    cleanup();
    deps.suppressNextClick();
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", cleanup);
  deps.setSelected([id]);
};
