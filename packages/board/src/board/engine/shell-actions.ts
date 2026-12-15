import { handleBoardKey } from "./keyboard";
import type { BoardDoc, Tool } from "../model";

type IShellState = {
  doc: BoardDoc;
  positions: Record<string, { x: number; y: number }>;
  needsFit: boolean;
  tool: Tool;
  selected: string[];
  selectedConnector: string | null;
  editing: string | null;
  creating: unknown;
  connecting: unknown;
  reconnecting: unknown;
};

export type IShellHost = {
  getState: () => IShellState;
  setValue: (key: string, value: unknown, reason: string) => void;
  cancelCreate: () => void;
  cancelConnect: () => void;
  cancelReconnect: () => void;
  undo: () => void;
  redo: () => void;
  duplicateSelection: () => void;
  groupSelection: () => void;
  ungroupSelection: () => void;
  copySelection: () => boolean;
  removeSelected: () => void;
  deleteConnector: (id: string) => void;
  clearSelection: () => void;
  viewport: {
    zoomBy: (factor: number) => void;
    zoomTo: (zoom: number) => void;
    panBy: (x: number, y: number) => void;
  };
  fitAll: () => void;
};

const cancelDrafts = (host: IShellHost, state: IShellState) => {
  if (state.creating) host.cancelCreate();
  if (state.connecting) host.cancelConnect();
  if (state.reconnecting) host.cancelReconnect();
};

const clearSelectionForTool = (host: IShellHost, state: IShellState) => {
  if (state.editing) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.isContentEditable) {
      active.blur();
    }
  }
  if (state.selected.length) host.setValue("selected", [], "tool");
  if (state.selectedConnector) {
    host.setValue("selectedConnector", null, "tool");
  }
  if (state.editing) host.setValue("editing", null, "tool");
};

const setTool = (host: IShellHost) => {
  return (tool: Tool) => {
    const current = host.getState();
    cancelDrafts(host, current);
    if (tool !== "select") clearSelectionForTool(host, current);
    host.setValue("tool", tool, "tool");
  };
};

const keyDown = (host: IShellHost, tool: (tool: Tool) => void) => {
  return (event: KeyboardEvent) =>
    handleBoardKey(event, {
      state: host.getState(),
      cancelCreate: host.cancelCreate,
      cancelConnect: host.cancelConnect,
      cancelReconnect: host.cancelReconnect,
      undo: host.undo,
      redo: host.redo,
      duplicateSelection: host.duplicateSelection,
      groupSelection: host.groupSelection,
      ungroupSelection: host.ungroupSelection,
      selectAll: () =>
        host.setValue("selected", [...host.getState().doc.order], "select-all"),
      copySelection: host.copySelection,
      removeSelected: host.removeSelected,
      deleteConnector: host.deleteConnector,
      clearSelection: host.clearSelection,
      setTool: tool,
      zoomBy: host.viewport.zoomBy,
      zoomTo: host.viewport.zoomTo,
      panBy: host.viewport.panBy,
    });
};

const mount = (host: IShellHost) => () => {
  if (!host.getState().needsFit) return;
  host.fitAll();
  host.setValue("needsFit", false, "mount");
};

const exportJson = (host: IShellHost) => () => {
  const current = host.getState();
  const payload = JSON.stringify(
    { doc: current.doc, positions: current.positions },
    null,
    2,
  );
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${current.doc.title.replace(/\s+/g, "-").toLowerCase()}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
};

export const createShellActions = (host: IShellHost) => {
  const setToolAction = setTool(host);
  return {
    setTool: setToolAction,
    keyDown: keyDown(host, setToolAction),
    mount: mount(host),
    exportJson: exportJson(host),
  };
};
