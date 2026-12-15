import { boundsOf, type BoardSnapshot, type BoardStateDoc } from "../model";
import type { IBoardHistory } from "./history";
import {
  remoteSnapshotPatch,
  replaceBoardSnapshot,
  restoreSnapshotEntry,
  type ISnapshotHost,
} from "./snapshot-controller";

type IWiringState = {
  doc: BoardStateDoc["doc"];
  positions: Record<string, { x: number; y: number }>;
  selected: string[];
  selectedConnector: string | null;
};

export type ISnapshotWiringHost = {
  getState: () => IWiringState;
  setValue: (key: string, value: unknown, reason: string) => void;
  history: IBoardHistory;
  refreshIds: () => void;
  clearClipboard: () => void;
  setOrigin: () => void;
  fitBounds: (bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => void;
};

export const createSnapshotWiring = (host: ISnapshotWiringHost) => {
  const fitAll = () => {
    const state = host.getState();
    const bounds = boundsOf(state.doc.order, state.doc, state.positions);
    if (!bounds) {
      host.setOrigin();
      return;
    }
    host.fitBounds(bounds);
  };
  const snapshotHost: ISnapshotHost = {
    getState: host.getState,
    setValue: (key, value, reason) => host.setValue(key, value, reason),
    clearHistory: () => host.history.clear(),
    clearClipboard: host.clearClipboard,
    refreshIds: host.refreshIds,
    fitAll,
  };
  const restore = (entry: BoardSnapshot) =>
    restoreSnapshotEntry(snapshotHost, entry);
  const replaceSnapshot = (incoming: BoardStateDoc, fit = true) =>
    replaceBoardSnapshot(snapshotHost, incoming, fit);
  const applyRemoteSnapshot = (incoming: BoardStateDoc) => {
    const patch = remoteSnapshotPatch(host.getState(), incoming);
    if (!patch) return;
    host.setValue("doc", incoming.doc, "sync");
    host.setValue("positions", incoming.positions, "sync");
    host.setValue("selected", patch.selected, "sync");
    host.setValue("selectedConnector", patch.selectedConnector, "sync");
    host.setValue("editing", null, "sync");
    host.refreshIds();
  };
  return {
    fitAll,
    restore,
    undo: () => host.history.undo(host.getState(), restore),
    redo: () => host.history.redo(host.getState(), restore),
    replaceSnapshot,
    applyRemoteSnapshot,
  };
};
