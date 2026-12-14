import type { Tool } from "../model";

type IKeyState = {
  creating: unknown;
  connecting: unknown;
  reconnecting: unknown;
  selected: string[];
  selectedConnector: string | null;
};

export type IKeyHandlers = {
  state: IKeyState;
  cancelCreate: () => void;
  cancelConnect: () => void;
  cancelReconnect: () => void;
  undo: () => void;
  redo: () => void;
  duplicateSelection: () => void;
  groupSelection: () => void;
  ungroupSelection: () => void;
  selectAll: () => void;
  copySelection: () => boolean;
  removeSelected: () => void;
  deleteConnector: (id: string) => void;
  clearSelection: () => void;
  setTool: (tool: Tool) => void;
  zoomBy: (factor: number) => void;
  zoomTo: (zoom: number) => void;
  panBy: (x: number, y: number) => void;
};

const TOOL_KEYS: Record<string, Tool> = {
  v: "select",
  h: "hand",
  s: "sticky",
  t: "text",
  r: "rect",
  o: "ellipse",
  d: "diamond",
};

const isEditableTarget = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  if (!element) return false;
  if (element.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName);
};

const cancelActiveGesture = (
  event: KeyboardEvent,
  state: IKeyState,
  handlers: IKeyHandlers,
) => {
  if (state.creating) {
    if (event.key === "Escape") {
      event.preventDefault();
      handlers.cancelCreate();
    }
    return true;
  }
  if (state.connecting) {
    if (event.key === "Escape") {
      event.preventDefault();
      handlers.cancelConnect();
    }
    return true;
  }
  if (state.reconnecting) {
    if (event.key === "Escape") {
      event.preventDefault();
      handlers.cancelReconnect();
    }
    return true;
  }
  return false;
};

const historyGroupKey = (
  event: KeyboardEvent,
  key: string,
  handlers: IKeyHandlers,
) => {
  if (key === "z") {
    event.preventDefault();
    if (event.shiftKey) handlers.redo();
    else handlers.undo();
    return true;
  }
  if (key === "d") {
    event.preventDefault();
    handlers.duplicateSelection();
    return true;
  }
  if (key === "g") {
    event.preventDefault();
    if (event.shiftKey) handlers.ungroupSelection();
    else handlers.groupSelection();
    return true;
  }
  if (key === "a") {
    event.preventDefault();
    handlers.selectAll();
    return true;
  }
  return false;
};

const clipboardKey = (
  event: KeyboardEvent,
  key: string,
  handlers: IKeyHandlers,
) => {
  if (key === "c") {
    if (handlers.copySelection()) event.preventDefault();
    return true;
  }
  if (key === "x") {
    if (handlers.copySelection()) {
      event.preventDefault();
      handlers.removeSelected();
    }
    return true;
  }
  return false;
};

const modifierKey = (
  event: KeyboardEvent,
  key: string,
  handlers: IKeyHandlers,
) =>
  historyGroupKey(event, key, handlers) || clipboardKey(event, key, handlers);

const editKey = (
  event: KeyboardEvent,
  key: string,
  state: IKeyState,
  handlers: IKeyHandlers,
) => {
  if (key === "delete" || key === "backspace") {
    event.preventDefault();
    if (state.selectedConnector) {
      handlers.deleteConnector(state.selectedConnector);
      return true;
    }
    handlers.removeSelected();
    return true;
  }
  if (key === "escape") {
    handlers.clearSelection();
    handlers.setTool("select");
    return true;
  }
  return false;
};

const zoomByKey = (event: KeyboardEvent, handlers: IKeyHandlers) => {
  if (event.key === "+" || event.key === "=") {
    event.preventDefault();
    handlers.zoomBy(1.2);
    return true;
  }
  if (event.key === "-") {
    event.preventDefault();
    handlers.zoomBy(1 / 1.2);
    return true;
  }
  return false;
};

const zoomKey = (event: KeyboardEvent, handlers: IKeyHandlers) => {
  if (event.metaKey || event.ctrlKey) return zoomByKey(event, handlers);
  if (event.key !== "0") return false;
  handlers.zoomTo(1);
  return true;
};

const toolKey = (event: KeyboardEvent, key: string, handlers: IKeyHandlers) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  const tool = TOOL_KEYS[key];
  if (!tool) return false;
  event.preventDefault();
  handlers.setTool(tool);
  return true;
};

const panKey = (
  event: KeyboardEvent,
  state: IKeyState,
  handlers: IKeyHandlers,
) => {
  if (state.selected.length || !event.key.startsWith("Arrow")) return false;
  event.preventDefault();
  const amount = event.shiftKey ? 120 : 40;
  if (event.key === "ArrowLeft") handlers.panBy(amount, 0);
  if (event.key === "ArrowRight") handlers.panBy(-amount, 0);
  if (event.key === "ArrowUp") handlers.panBy(0, amount);
  if (event.key === "ArrowDown") handlers.panBy(0, -amount);
  return true;
};

const commandKey = (
  event: KeyboardEvent,
  state: IKeyState,
  key: string,
  handlers: IKeyHandlers,
) => {
  if (editKey(event, key, state, handlers)) return true;
  if (zoomKey(event, handlers)) return true;
  return toolKey(event, key, handlers);
};

export const handleBoardKey = (
  event: KeyboardEvent,
  handlers: IKeyHandlers,
) => {
  const state = handlers.state;
  if (cancelActiveGesture(event, state, handlers)) return;
  if (isEditableTarget(event.target)) return;
  const key = event.key.toLowerCase();
  if ((event.metaKey || event.ctrlKey) && modifierKey(event, key, handlers)) {
    return;
  }
  if (commandKey(event, state, key, handlers)) return;
  panKey(event, state, handlers);
};
