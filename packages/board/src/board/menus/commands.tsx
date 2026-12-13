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

/* The command table is static data; its length is intentional. */
// oxlint-disable-next-line max-lines-per-function complexity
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
  const commands: Command[] = [
    {
      id: "tool-select",
      label: "Select tool",
      group: "Tools",
      hint: "V",
      run: () => api.setTool("select"),
    },
    {
      id: "tool-hand",
      label: "Hand tool",
      group: "Tools",
      hint: "H",
      run: () => api.setTool("hand"),
    },
    {
      id: "tool-sticky",
      label: "Sticky tool",
      group: "Tools",
      hint: "S",
      run: () => api.setTool("sticky"),
    },
    {
      id: "tool-rect",
      label: "Rectangle tool",
      group: "Tools",
      hint: "R",
      run: () => api.setTool("rect"),
    },
    {
      id: "tool-ellipse",
      label: "Ellipse tool",
      group: "Tools",
      hint: "O",
      run: () => api.setTool("ellipse"),
    },
    {
      id: "tool-diamond",
      label: "Diamond tool",
      group: "Tools",
      hint: "D",
      run: () => api.setTool("diamond"),
    },
    {
      id: "tool-text",
      label: "Text tool",
      group: "Tools",
      hint: "T",
      run: () => api.setTool("text"),
    },
    {
      id: "tool-section",
      label: "Section tool",
      group: "Tools",
      hint: "F",
      run: () => api.setTool("section"),
    },
    {
      id: "insert-sticky",
      label: "New sticky note",
      group: "Insert",
      keywords: "add create note",
      run: () => api.addObject("sticky"),
    },
    {
      id: "insert-rect",
      label: "New rectangle",
      group: "Insert",
      keywords: "add create shape",
      run: () => api.addObject("rect"),
    },
    {
      id: "insert-ellipse",
      label: "New ellipse",
      group: "Insert",
      keywords: "add create oval shape",
      run: () => api.addObject("ellipse"),
    },
    {
      id: "insert-diamond",
      label: "New diamond",
      group: "Insert",
      keywords: "add create prism shape",
      run: () => api.addObject("diamond"),
    },
    {
      id: "insert-text",
      label: "New text",
      group: "Insert",
      keywords: "add create copy",
      run: () => api.addObject("text"),
    },
    {
      id: "insert-section",
      label: "New section",
      group: "Insert",
      keywords: "frame group area container",
      run: () => api.addObject("section"),
    },
    {
      id: "insert-image",
      label: "Search images",
      group: "Insert",
      keywords: "photo picture web stock",
      run: onSearchImages,
    },
    {
      id: "insert-icon",
      label: "Insert icon",
      group: "Insert",
      keywords: "icon logo symbol iconify glyph",
      run: onSearchIcons,
    },
    {
      id: "insert-code",
      label: "New code block",
      group: "Insert",
      keywords: "code snippet fenced developer",
      run: () => api.addCodeBlock(),
    },
    {
      id: "arrange-align-left",
      label: "Align left",
      group: "Arrange",
      keywords: "align left arrange",
      run: () => api.arrangeSelection("left"),
    },
    {
      id: "arrange-align-center",
      label: "Align horizontal centers",
      group: "Arrange",
      keywords: "align center middle arrange",
      run: () => api.arrangeSelection("center"),
    },
    {
      id: "arrange-align-right",
      label: "Align right",
      group: "Arrange",
      keywords: "align right arrange",
      run: () => api.arrangeSelection("right"),
    },
    {
      id: "arrange-align-top",
      label: "Align top",
      group: "Arrange",
      keywords: "align top arrange",
      run: () => api.arrangeSelection("top"),
    },
    {
      id: "arrange-align-middle",
      label: "Align vertical centers",
      group: "Arrange",
      keywords: "align middle center arrange",
      run: () => api.arrangeSelection("middle"),
    },
    {
      id: "arrange-align-bottom",
      label: "Align bottom",
      group: "Arrange",
      keywords: "align bottom arrange",
      run: () => api.arrangeSelection("bottom"),
    },
    {
      id: "arrange-distribute-x",
      label: "Distribute horizontally",
      group: "Arrange",
      keywords: "distribute spacing horizontal arrange",
      run: () => api.arrangeSelection("distribute-x"),
    },
    {
      id: "arrange-distribute-y",
      label: "Distribute vertically",
      group: "Arrange",
      keywords: "distribute spacing vertical arrange",
      run: () => api.arrangeSelection("distribute-y"),
    },
    {
      id: "arrange-forward",
      label: "Bring forward",
      group: "Arrange",
      keywords: "order layer front z",
      run: () => api.reorderSelection("forward"),
    },
    {
      id: "arrange-front",
      label: "Bring to front",
      group: "Arrange",
      keywords: "order layer top z",
      run: () => api.reorderSelection("front"),
    },
    {
      id: "arrange-backward",
      label: "Bring backward",
      group: "Arrange",
      keywords: "order layer back z",
      run: () => api.reorderSelection("backward"),
    },
    {
      id: "arrange-back",
      label: "Bring to back",
      group: "Arrange",
      keywords: "order layer bottom z",
      run: () => api.reorderSelection("back"),
    },
    {
      id: "group",
      label: "Group selection",
      group: "Arrange",
      hint: "⌘G",
      keywords: "combine together",
      run: () => api.groupSelection(),
    },
    {
      id: "ungroup",
      label: "Ungroup selection",
      group: "Arrange",
      hint: "⌘⇧G",
      keywords: "separate uncombine",
      run: () => api.ungroupSelection(),
    },
    {
      id: "undo",
      label: "Undo",
      group: "Edit",
      hint: "⌘Z",
      run: () => api.undo(),
    },
    {
      id: "redo",
      label: "Redo",
      group: "Edit",
      hint: "⇧⌘Z",
      run: () => api.redo(),
    },
    {
      id: "duplicate",
      label: "Clone selection",
      keywords: "duplicate copy",
      group: "Edit",
      hint: "⌘D",
      run: () => api.duplicateSelection(),
    },
    {
      id: "copy",
      label: "Copy selection",
      group: "Edit",
      hint: "⌘C",
      run: () => api.copySelection(),
    },
    {
      id: "cut",
      label: "Cut selection",
      group: "Edit",
      hint: "⌘X",
      run: () => {
        api.copySelection();
        api.removeSelected();
      },
    },
    {
      id: "paste",
      label: "Paste",
      group: "Edit",
      hint: "⌘V",
      run: () => api.paste(),
    },
    {
      id: "delete",
      label: "Delete selection",
      group: "Edit",
      hint: "⌫",
      run: () => api.removeSelected(),
    },
    {
      id: "select-all",
      label: "Select all",
      group: "Edit",
      hint: "⌘A",
      run: () => api.selection.toggleAll({ reason: "command" }),
    },
    {
      id: "deselect",
      label: "Clear selection",
      group: "Edit",
      hint: "Esc",
      run: () => api.clearSelection(),
    },
    ...(selectedObject
      ? [
          {
            id: "edit-selected",
            label: "Edit selected object",
            group: "Edit",
            keywords: "text type",
            run: () => api.beginEdit(selectedObject.id),
          } satisfies Command,
        ]
      : []),
    {
      id: "zoom-in",
      label: "Zoom in",
      group: "View",
      hint: "⌘+",
      run: () => api.viewport.zoomBy(1.2),
    },
    {
      id: "zoom-out",
      label: "Zoom out",
      group: "View",
      hint: "⌘−",
      run: () => api.viewport.zoomBy(1 / 1.2),
    },
    {
      id: "fit",
      label: "Fit board to view",
      group: "View",
      hint: "⇧1",
      run: () => api.fitAll(),
    },
    {
      id: "theme",
      label:
        state.theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
      group: "View",
      keywords: "theme appearance color",
      run: () => api.toggleTheme(),
    },
    {
      id: "export",
      label: "Export board as JSON",
      group: "View",
      keywords: "download save",
      run: () => api.exportJson(),
    },
    {
      id: "align-left",
      label: "Align text left",
      group: "Object",
      run: () => api.setAlign("left"),
    },
    {
      id: "align-center",
      label: "Align text center",
      group: "Object",
      run: () => api.setAlign("center"),
    },
    {
      id: "align-right",
      label: "Align text right",
      group: "Object",
      run: () => api.setAlign("right"),
    },
    ...(() => {
      const objects = state.selected
        .map(id => state.doc.objects[id])
        .filter(Boolean);
      const palette = colorPaletteForObjects(objects);
      if (palette === "text") {
        return TEXT_COLOR_IDS.map(
          color =>
            ({
              id: `text-color-${color}`,
              label: `Text color: ${TEXT_COLORS[color].label}`,
              group: "Object",
              keywords: `text color ${color}`,
              run: () => api.setColor(color),
            }) satisfies Command,
        );
      }
      if (palette === "sticker") {
        return STICKER_COLOR_IDS.map(
          color =>
            ({
              id: `sticker-color-${color}`,
              label: `Sticker: ${COLORS[color].label}`,
              group: "Object",
              keywords: `sticker fill color ${color}`,
              run: () => api.setColor(color),
            }) satisfies Command,
        );
      }
      if (palette === "shape") {
        return [...SHAPE_SOLID_COLOR_IDS, ...SHAPE_TINT_COLOR_IDS].map(
          color =>
            ({
              id: `shape-color-${color}`,
              label: `Figure: ${COLORS[color].label}`,
              group: "Object",
              keywords: `fill figure color ${color}`,
              run: () => api.setColor(color),
            }) satisfies Command,
        );
      }
      return [];
    })(),
  ];

  if (connector) {
    commands.push(
      {
        id: "connector-straight",
        label: "Connector: straight",
        group: "Connector",
        run: () => api.setConnectorStyle(connector.id, { join: "straight" }),
      },
      {
        id: "connector-curve",
        label: "Connector: curve",
        group: "Connector",
        run: () => api.setConnectorStyle(connector.id, { join: "curve" }),
      },
      {
        id: "connector-elbow",
        label: "Connector: Z joints",
        group: "Connector",
        run: () => api.setConnectorStyle(connector.id, { join: "elbow" }),
      },
      {
        id: "connector-solid",
        label: "Connector: solid",
        group: "Connector",
        run: () => api.setConnectorStyle(connector.id, { dash: "solid" }),
      },
      {
        id: "connector-dashed",
        label: "Connector: dashed",
        group: "Connector",
        run: () => api.setConnectorStyle(connector.id, { dash: "dashed" }),
      },
      ...EDGE_COLOR_IDS.map(
        color =>
          ({
            id: `connector-color-${color}`,
            label: `Connector color: ${EDGE_COLORS[color].label}`,
            group: "Connector",
            run: () => api.setConnectorStyle(connector.id, { color }),
          }) satisfies Command,
      ),
      {
        id: "connector-caps-none",
        label: "Connector: no endpoint caps",
        group: "Connector",
        run: () =>
          api.setConnectorStyle(connector.id, {
            start: "none",
            end: "none",
          }),
      },
      {
        id: "connector-caps-arrows",
        label: "Connector: arrows at both ends",
        group: "Connector",
        run: () =>
          api.setConnectorStyle(connector.id, {
            start: "arrow",
            end: "arrow",
          }),
      },
      {
        id: "connector-caps-end",
        label: "Connector: arrow at end",
        group: "Connector",
        run: () =>
          api.setConnectorStyle(connector.id, {
            start: "none",
            end: "arrow",
          }),
      },
      {
        id: "connector-delete",
        label: "Delete connector",
        group: "Connector",
        run: () => api.deleteConnector(connector.id),
      },
    );
  }

  return commands;
}
