import type { BoardDoc, BoardSnapshot, Point } from "../model";

type IHistoryState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
};

const snapshot = (state: IHistoryState): BoardSnapshot => ({
  doc: structuredClone(state.doc),
  positions: structuredClone(state.positions),
  selected: [...state.selected],
});

export const createBoardHistory = (
  onCounts: (past: number, future: number) => void,
) => {
  const past: BoardSnapshot[] = [];
  const future: BoardSnapshot[] = [];
  const sync = () => onCounts(past.length, future.length);

  const pushSnapshot = (entry: BoardSnapshot) => {
    past.push(entry);
    if (past.length > 100) past.shift();
    future.length = 0;
    sync();
  };

  const push = (state: IHistoryState) => pushSnapshot(snapshot(state));

  const undo = (
    state: IHistoryState,
    restore: (entry: BoardSnapshot) => void,
  ) => {
    if (!past.length) return;
    future.push(snapshot(state));
    restore(past.pop()!);
    sync();
  };

  const redo = (
    state: IHistoryState,
    restore: (entry: BoardSnapshot) => void,
  ) => {
    if (!future.length) return;
    past.push(snapshot(state));
    restore(future.pop()!);
    sync();
  };

  const clear = () => {
    past.length = 0;
    future.length = 0;
    sync();
  };

  return { snapshot, pushSnapshot, push, undo, redo, clear };
};

export type IBoardHistory = ReturnType<typeof createBoardHistory>;
