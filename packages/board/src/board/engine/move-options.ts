import type {
  MoveDraft,
  MoveOptions,
  MovePoint,
  MoveReason,
} from "@ui-sdk/core";
import type { BoardDoc, Point } from "../model";
import { GRID } from "./geometry";

type IMoveState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
  viewport: { zoom: number };
  moving: MoveDraft | null;
  settling: MoveDraft | null;
};

export type IMoveOptionsHost = {
  getState: () => IMoveState;
  setPositions: (
    positions: Record<string, MovePoint>,
    details: { reason: MoveReason; event?: Event },
  ) => boolean;
  resetHistory: () => void;
  snap: (
    state: IMoveState,
    offset: { dx: number; dy: number },
    keys: string[],
  ) => { dx: number; dy: number };
  onDraftChange: (
    draft: MoveDraft | null,
    details: { event: PointerEvent },
  ) => void;
  label: (key: string) => string;
};

export const createBoardMoveOptions = (
  host: IMoveOptionsHost,
): MoveOptions<IMoveState> => ({
  key: "positions",
  draft: "moving",
  set: (value, details) => {
    host.resetHistory();
    return host.setPositions(value, details);
  },
  group: key => {
    const selected = host.getState().selected;
    return selected.includes(key) && selected.length > 1 ? selected : [key];
  },
  scale: () => host.getState().viewport.zoom,
  // The snap callback already resolves grid/guide alignment; rounding the
  // committed offset again would knock it off the guide.
  step: () => 1,
  largeStep: () => GRID * 10,
  snap: ({ dx, dy }, { keys }) => host.snap(host.getState(), { dx, dy }, keys),
  onDraftChange: draft =>
    host.onDraftChange(draft, { event: new PointerEvent("pointermove") }),
  label: key => host.label(key),
});
