import type { MoveDraft } from "@ui-sdk/core";
import type { BoardDoc, Point } from "../model";
import type { GapGuide } from "./types";
import { createMoveDraftHandler } from "./move/draft";

type IMoveWiringState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  viewport: { zoom: number };
  guides: { x: number | null; y: number | null } | null;
  gapGuides: GapGuide[];
  settling: MoveDraft | null;
};

export type IMoveWiringHost = {
  getState: () => IMoveWiringState;
  center: () => Point;
  isShiftHeld: () => boolean;
  pushHistory: () => void;
  setGuidesNull: () => void;
  setGapGuidesEmpty: () => void;
  setSettling: (draft: MoveDraft | null) => void;
  setGuides: (guides: { x: number | null; y: number | null } | null) => void;
  setGapGuides: (guides: GapGuide[]) => void;
};

export const createMoveWiring = (host: IMoveWiringHost) => {
  const moveDraft = createMoveDraftHandler({
    getPositions: () => host.getState().positions,
    getGapGuides: () => host.getState().gapGuides,
    getSettling: () => host.getState().settling,
    pushHistory: () => host.pushHistory(),
    setGuidesNull: host.setGuidesNull,
    clearGapGuides: host.setGapGuidesEmpty,
    setSettling: host.setSettling,
  });
  const moveSnapHost = () => ({
    getState: host.getState,
    center: host.center,
    shiftHeld: host.isShiftHeld,
    setGuides: host.setGuides,
    setGapGuides: host.setGapGuides,
  });
  return { moveDraft, moveSnapHost };
};
