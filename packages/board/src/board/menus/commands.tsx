import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import {
  COLORS,
  EDGE_COLOR_IDS,
  EDGE_COLORS,
  SHAPE_SOLID_COLOR_IDS,
  SHAPE_TINT_COLOR_IDS,
  STICKER_COLOR_IDS,
  TEXT_COLORS,
  TEXT_COLOR_IDS,
  colorPaletteForObjects,
} from "../model";
import type { Command } from "./types";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;
type CommandExtra = Partial<Pick<Command, "hint" | "keywords">>;
type Connector = BoardState["doc"]["connectors"][number];

const cmd = (
  id: string,
  label: string,
  group: string,
  run: () => void,
  extra: CommandExtra = {},
): Command => ({ id, label, group, run, ...extra });

const toolCommands = (api: BoardApi) => [
  cmd("tool-select", "Select tool", "Tools", () => api.setTool("select"), {
    hint: "V",
  }),
  cmd("tool-hand", "Hand tool", "Tools", () => api.setTool("hand"), {
    hint: "H",
  }),
  cmd("tool-sticky", "Sticky tool", "Tools", () => api.setTool("sticky"), {
    hint: "S",
  }),
  cmd("tool-rect", "Rectangle tool", "Tools", () => api.setTool("rect"), {
    hint: "R",
  }),
  cmd("tool-ellipse", "Ellipse tool", "Tools", () => api.setTool("ellipse"), {
    hint: "O",
  }),
  cmd("tool-diamond", "Diamond tool", "Tools", () => api.setTool("diamond"), {
    hint: "D",
  }),
  cmd("tool-text", "Text tool", "Tools", () => api.setTool("text"), {
    hint: "T",
  }),
  cmd("tool-section", "Section tool", "Tools", () => api.setTool("section"), {
    hint: "F",
  }),
];

const insertCommands = (
  api: BoardApi,
  onSearchImages: () => void,
  onSearchIcons: () => void,
) => [
  cmd(
    "insert-sticky",
    "New sticky note",
    "Insert",
    () => api.addObject("sticky"),
    { keywords: "add create note" },
  ),
  cmd("insert-rect", "New rectangle", "Insert", () => api.addObject("rect"), {
    keywords: "add create shape",
  }),
  cmd(
    "insert-ellipse",
    "New ellipse",
    "Insert",
    () => api.addObject("ellipse"),
    { keywords: "add create oval shape" },
  ),
  cmd(
    "insert-diamond",
    "New diamond",
    "Insert",
    () => api.addObject("diamond"),
    { keywords: "add create prism shape" },
  ),
  cmd("insert-text", "New text", "Insert", () => api.addObject("text"), {
    keywords: "add create copy",
  }),
  cmd(
    "insert-section",
    "New section",
    "Insert",
    () => api.addObject("section"),
    { keywords: "frame group area container" },
  ),
  cmd("insert-image", "Search images", "Insert", onSearchImages, {
    keywords: "photo picture web stock",
  }),
  cmd("insert-icon", "Insert icon", "Insert", onSearchIcons, {
    keywords: "icon logo symbol iconify glyph",
  }),
  cmd("insert-code", "New code block", "Insert", () => api.addCodeBlock(), {
    keywords: "code snippet fenced developer",
  }),
];

const alignHorizontalCommands = (api: BoardApi) => [
  cmd(
    "arrange-align-left",
    "Align left",
    "Arrange",
    () => api.arrangeSelection("left"),
    { keywords: "align left arrange" },
  ),
  cmd(
    "arrange-align-center",
    "Align horizontal centers",
    "Arrange",
    () => api.arrangeSelection("center"),
    { keywords: "align center middle arrange" },
  ),
  cmd(
    "arrange-align-right",
    "Align right",
    "Arrange",
    () => api.arrangeSelection("right"),
    { keywords: "align right arrange" },
  ),
];

const alignVerticalCommands = (api: BoardApi) => [
  cmd(
    "arrange-align-top",
    "Align top",
    "Arrange",
    () => api.arrangeSelection("top"),
    { keywords: "align top arrange" },
  ),
  cmd(
    "arrange-align-middle",
    "Align vertical centers",
    "Arrange",
    () => api.arrangeSelection("middle"),
    { keywords: "align middle center arrange" },
  ),
  cmd(
    "arrange-align-bottom",
    "Align bottom",
    "Arrange",
    () => api.arrangeSelection("bottom"),
    { keywords: "align bottom arrange" },
  ),
  cmd(
    "arrange-distribute-x",
    "Distribute horizontally",
    "Arrange",
    () => api.arrangeSelection("distribute-x"),
    { keywords: "distribute spacing horizontal arrange" },
  ),
  cmd(
    "arrange-distribute-y",
    "Distribute vertically",
    "Arrange",
    () => api.arrangeSelection("distribute-y"),
    { keywords: "distribute spacing vertical arrange" },
  ),
];

const alignCommands = (api: BoardApi) => [
  ...alignHorizontalCommands(api),
  ...alignVerticalCommands(api),
];

const reorderCommands = (api: BoardApi) => [
  cmd(
    "arrange-forward",
    "Bring forward",
    "Arrange",
    () => api.reorderSelection("forward"),
    { keywords: "order layer front z" },
  ),
  cmd(
    "arrange-front",
    "Bring to front",
    "Arrange",
    () => api.reorderSelection("front"),
    { keywords: "order layer top z" },
  ),
  cmd(
    "arrange-backward",
    "Bring backward",
    "Arrange",
    () => api.reorderSelection("backward"),
    { keywords: "order layer back z" },
  ),
  cmd(
    "arrange-back",
    "Bring to back",
    "Arrange",
    () => api.reorderSelection("back"),
    { keywords: "order layer bottom z" },
  ),
  cmd("group", "Group selection", "Arrange", () => api.groupSelection(), {
    hint: "⌘G",
    keywords: "combine together",
  }),
  cmd("ungroup", "Ungroup selection", "Arrange", () => api.ungroupSelection(), {
    hint: "⌘⇧G",
    keywords: "separate uncombine",
  }),
];

const arrangeCommands = (api: BoardApi) => [
  ...alignCommands(api),
  ...reorderCommands(api),
];

const editCommands = (api: BoardApi) => [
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

const viewCommands = (state: BoardState, api: BoardApi) => [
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

const colorCommands = (state: BoardState, api: BoardApi) => {
  const objects = state.selected
    .map(id => state.doc.objects[id])
    .filter(Boolean);
  const palette = colorPaletteForObjects(objects);
  if (palette === "text") {
    return TEXT_COLOR_IDS.map(color =>
      cmd(
        `text-color-${color}`,
        `Text color: ${TEXT_COLORS[color].label}`,
        "Object",
        () => api.setColor(color),
        { keywords: `text color ${color}` },
      ),
    );
  }
  if (palette === "sticker") {
    return STICKER_COLOR_IDS.map(color =>
      cmd(
        `sticker-color-${color}`,
        `Sticker: ${COLORS[color].label}`,
        "Object",
        () => api.setColor(color),
        { keywords: `sticker fill color ${color}` },
      ),
    );
  }
  if (palette === "shape") {
    return [...SHAPE_SOLID_COLOR_IDS, ...SHAPE_TINT_COLOR_IDS].map(color =>
      cmd(
        `shape-color-${color}`,
        `Figure: ${COLORS[color].label}`,
        "Object",
        () => api.setColor(color),
        { keywords: `fill figure color ${color}` },
      ),
    );
  }
  return [];
};

const objectCommands = (state: BoardState, api: BoardApi) => [
  cmd("align-left", "Align text left", "Object", () => api.setAlign("left")),
  cmd("align-center", "Align text center", "Object", () =>
    api.setAlign("center"),
  ),
  cmd("align-right", "Align text right", "Object", () => api.setAlign("right")),
  ...colorCommands(state, api),
];

const connectorCommands = (connector: Connector, api: BoardApi) => [
  cmd("connector-straight", "Connector: straight", "Connector", () =>
    api.setConnectorStyle(connector.id, { join: "straight" }),
  ),
  cmd("connector-curve", "Connector: curve", "Connector", () =>
    api.setConnectorStyle(connector.id, { join: "curve" }),
  ),
  cmd("connector-elbow", "Connector: Z joints", "Connector", () =>
    api.setConnectorStyle(connector.id, { join: "elbow" }),
  ),
  cmd("connector-solid", "Connector: solid", "Connector", () =>
    api.setConnectorStyle(connector.id, { dash: "solid" }),
  ),
  cmd("connector-dashed", "Connector: dashed", "Connector", () =>
    api.setConnectorStyle(connector.id, { dash: "dashed" }),
  ),
  ...EDGE_COLOR_IDS.map(color =>
    cmd(
      `connector-color-${color}`,
      `Connector color: ${EDGE_COLORS[color].label}`,
      "Connector",
      () => api.setConnectorStyle(connector.id, { color }),
    ),
  ),
  cmd("connector-caps-none", "Connector: no endpoint caps", "Connector", () =>
    api.setConnectorStyle(connector.id, { start: "none", end: "none" }),
  ),
  cmd(
    "connector-caps-arrows",
    "Connector: arrows at both ends",
    "Connector",
    () => api.setConnectorStyle(connector.id, { start: "arrow", end: "arrow" }),
  ),
  cmd("connector-caps-end", "Connector: arrow at end", "Connector", () =>
    api.setConnectorStyle(connector.id, { start: "none", end: "arrow" }),
  ),
  cmd("connector-delete", "Delete connector", "Connector", () =>
    api.deleteConnector(connector.id),
  ),
];

export function buildCommands(
  state: BoardState,
  api: BoardApi,
  onSearchImages: () => void,
  onSearchIcons: () => void,
): Command[] {
  const connector = state.selectedConnector
    ? state.doc.connectors.find(item => item.id === state.selectedConnector)
    : null;
  const selectedObject =
    state.selected.length === 1 ? state.doc.objects[state.selected[0]] : null;
  const commands = [
    ...toolCommands(api),
    ...insertCommands(api, onSearchImages, onSearchIcons),
    ...arrangeCommands(api),
    ...editCommands(api),
    ...(selectedObject
      ? [
          cmd(
            "edit-selected",
            "Edit selected object",
            "Edit",
            () => api.beginEdit(selectedObject.id),
            { keywords: "text type" },
          ),
        ]
      : []),
    ...viewCommands(state, api),
    ...objectCommands(state, api),
  ];
  if (connector) commands.push(...connectorCommands(connector, api));
  return commands;
}
