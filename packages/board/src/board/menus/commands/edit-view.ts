import { cmd, type BoardApi, type BoardState } from "./types";

export const editCommands = (api: BoardApi) => [
  cmd("undo", "Undo", "Edit", () => api.undo(), { hint: "⌘Z" }),
  cmd("redo", "Redo", "Edit", () => api.redo(), { hint: "⇧⌘Z" }),
  cmd("duplicate", "Clone selection", "Edit", () => api.duplicateSelection(), {
    hint: "⌘D",
    keywords: "duplicate copy",
  }),
  cmd("copy", "Copy selection", "Edit", () => api.copySelection(), {
    hint: "⌘C",
  }),
  cmd(
    "cut",
    "Cut selection",
    "Edit",
    () => {
      api.copySelection();
      api.removeSelected();
    },
    { hint: "⌘X" },
  ),
  cmd("paste", "Paste", "Edit", () => api.paste(), { hint: "⌘V" }),
  cmd("delete", "Delete selection", "Edit", () => api.removeSelected(), {
    hint: "⌫",
  }),
  cmd(
    "select-all",
    "Select all",
    "Edit",
    () => api.selection.toggleAll({ reason: "command" }),
    { hint: "⌘A" },
  ),
  cmd("deselect", "Clear selection", "Edit", () => api.clearSelection(), {
    hint: "Esc",
  }),
];

export const viewCommands = (state: BoardState, api: BoardApi) => [
  cmd("zoom-in", "Zoom in", "View", () => api.viewport.zoomBy(1.2), {
    hint: "⌘+",
  }),
  cmd("zoom-out", "Zoom out", "View", () => api.viewport.zoomBy(1 / 1.2), {
    hint: "⌘−",
  }),
  cmd("fit", "Fit board to view", "View", () => api.fitAll(), { hint: "⇧1" }),
  cmd(
    "theme",
    state.theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
    "View",
    () => api.toggleTheme(),
    { keywords: "theme appearance color" },
  ),
  cmd("export", "Export board as JSON", "View", () => api.exportJson(), {
    keywords: "download save",
  }),
];
