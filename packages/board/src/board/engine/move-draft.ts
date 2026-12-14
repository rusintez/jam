import type { MoveDraft } from "@ui-sdk/core";
import type { BoardDoc, Point } from "../model";
import { computeMoveSnap } from "./move-snap";
import type { GapGuide } from "./types";

type IGuides = { x: number | null; y: number | null } | null;

type IMoveSnapshot = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  viewport: { zoom: number };
  guides: IGuides;
  gapGuides: GapGuide[];
};

export type IMoveSnapHost = {
  getState: () => IMoveSnapshot;
  center: () => Point;
  shiftHeld: () => boolean;
  setGuides: (guides: IGuides) => void;
  setGapGuides: (guides: GapGuide[]) => void;
};

const guidesFrom = (guides: IGuides): IGuides =>
  guides && (guides.x !== null || guides.y !== null) ? guides : null;

const guidesChanged = (current: IGuides, next: IGuides) =>
  current?.x !== (next?.x ?? null) || current?.y !== (next?.y ?? null);

export const snapMoveDraft = (
  host: IMoveSnapHost,
  offset: { dx: number; dy: number },
  keys: string[],
) => {
  const state = host.getState();
  const result = computeMoveSnap({
    state,
    keys,
    dx: offset.dx,
    dy: offset.dy,
    center: host.center(),
    shiftHeld: host.shiftHeld(),
  });
  const guides = guidesFrom(result.guides);
  if (guidesChanged(state.guides, guides)) host.setGuides(guides);
  if (JSON.stringify(state.gapGuides) !== JSON.stringify(result.gapGuides)) {
    host.setGapGuides(result.gapGuides);
  }
  return { dx: result.dx, dy: result.dy };
};

export type IMoveDraftHost = {
  getPositions: () => Record<string, Point>;
  getGapGuides: () => GapGuide[];
  getSettling: () => MoveDraft | null;
  pushHistory: () => void;
  setGuidesNull: () => void;
  clearGapGuides: () => void;
  setSettling: (draft: MoveDraft | null) => void;
};

type IDraftState = {
  historyPushed: boolean;
  last: MoveDraft | null;
  starts: Record<string, Point> | null;
  frame: number;
};

const beginDraft = (
  draft: MoveDraft,
  host: IMoveDraftHost,
  state: IDraftState,
) => {
  if (!state.historyPushed) {
    host.pushHistory();
    state.historyPushed = true;
  }
  if (state.frame) {
    cancelAnimationFrame(state.frame);
    state.frame = 0;
  }
  if (!state.last) {
    const current = host.getPositions();
    state.starts = {};
    for (const key of draft.keys) {
      if (current[key]) state.starts[key] = { ...current[key] };
    }
  }
  state.last = draft;
  if (host.getSettling()) host.setSettling(null);
};

const finishDraft = (
  last: MoveDraft,
  start: Record<string, Point>,
  host: IMoveDraftHost,
  state: IDraftState,
) => {
  host.setSettling(last);
  let frames = 0;
  const check = () => {
    const positions = host.getPositions();
    const moved = Object.keys(start).some(
      key =>
        positions[key] &&
        (positions[key].x !== start[key].x ||
          positions[key].y !== start[key].y),
    );
    frames += 1;
    if (moved || frames > 3) {
      state.frame = 0;
      state.starts = null;
      if (host.getSettling()) host.setSettling(null);
      return;
    }
    state.frame = requestAnimationFrame(check);
  };
  state.frame = requestAnimationFrame(check);
};

const endDraft = (host: IMoveDraftHost, state: IDraftState) => {
  state.historyPushed = false;
  host.setGuidesNull();
  if (host.getGapGuides().length) host.clearGapGuides();
  const last = state.last;
  const start = state.starts;
  state.last = null;
  if (!last || (!last.dx && !last.dy) || !start) {
    state.starts = null;
    return;
  }
  finishDraft(last, start, host, state);
};

export const createMoveDraftHandler = (host: IMoveDraftHost) => {
  const state: IDraftState = {
    historyPushed: false,
    last: null,
    starts: null,
    frame: 0,
  };
  return {
    onDraftChange: (draft: MoveDraft | null) => {
      if (draft) beginDraft(draft, host, state);
      else endDraft(host, state);
    },
    resetHistory: () => {
      state.historyPushed = false;
    },
    dragStartPositions: () => state.starts,
  };
};
