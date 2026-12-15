import type { BoardSnapshot, BoardStateDoc } from "../model";

export type SnapshotKey =
  | "doc"
  | "positions"
  | "selected"
  | "selectedConnector"
  | "editing"
  | "connecting"
  | "connectDrop"
  | "pathSnap"
  | "gapGuides"
  | "reconnecting"
  | "moving"
  | "settling"
  | "creating"
  | "needsFit";

type SnapshotState = {
  doc: BoardStateDoc["doc"];
  positions: Record<string, { x: number; y: number }>;
  selected: string[];
  selectedConnector: string | null;
};

export type ISnapshotHost = {
  getState: () => SnapshotState;
  setValue: (key: SnapshotKey, value: unknown, reason: string) => void;
  clearHistory: () => void;
  clearClipboard: () => void;
  refreshIds: () => void;
  fitAll: () => void;
};

export const restoreSnapshotEntry = (
  host: ISnapshotHost,
  entry: BoardSnapshot,
) => {
  host.setValue("doc", entry.doc, "history");
  host.setValue("positions", entry.positions, "history");
  host.setValue("selected", entry.selected, "history");
  const currentConnector = host.getState().selectedConnector;
  host.setValue(
    "selectedConnector",
    currentConnector &&
      entry.doc.connectors.some(connector => connector.id === currentConnector)
      ? currentConnector
      : null,
    "history",
  );
  for (const key of [
    "connecting",
    "connectDrop",
    "reconnecting",
    "pathSnap",
    "creating",
    "settling",
    "editing",
  ] as const) {
    host.setValue(key, null, "history");
  }
  host.setValue("gapGuides", [], "history");
};

export const replaceBoardSnapshot = (
  host: ISnapshotHost,
  incoming: BoardStateDoc,
  fit = true,
) => {
  host.clearHistory();
  host.clearClipboard();
  host.setValue("doc", incoming.doc, "load");
  host.setValue("positions", incoming.positions, "load");
  host.setValue("selected", [], "load");
  host.setValue("selectedConnector", null, "load");
  for (const key of [
    "editing",
    "connecting",
    "connectDrop",
    "gapGuides",
    "reconnecting",
    "moving",
    "settling",
    "creating",
  ] as const) {
    host.setValue(key, key === "gapGuides" ? [] : null, "load");
  }
  host.setValue("needsFit", false, "load");
  host.refreshIds();
  if (fit) host.fitAll();
};

export const remoteSnapshotPatch = (
  current: SnapshotState,
  incoming: BoardStateDoc,
) => {
  if (
    JSON.stringify(current.doc) === JSON.stringify(incoming.doc) &&
    JSON.stringify(current.positions) === JSON.stringify(incoming.positions)
  ) {
    return null;
  }
  return {
    selected: current.selected.filter(id => Boolean(incoming.doc.objects[id])),
    selectedConnector:
      current.selectedConnector &&
      incoming.doc.connectors.some(
        connector => connector.id === current.selectedConnector,
      )
        ? current.selectedConnector
        : null,
  };
};
