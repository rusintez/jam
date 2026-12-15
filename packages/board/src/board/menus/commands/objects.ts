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
} from "../../model";
import { cmd, type BoardApi, type BoardState, type Connector } from "./types";

export const colorCommands = (state: BoardState, api: BoardApi) => {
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

export const objectCommands = (state: BoardState, api: BoardApi) => [
  cmd("align-left", "Align text left", "Object", () => api.setAlign("left")),
  cmd("align-center", "Align text center", "Object", () =>
    api.setAlign("center"),
  ),
  cmd("align-right", "Align text right", "Object", () => api.setAlign("right")),
  ...colorCommands(state, api),
];

export const connectorCommands = (connector: Connector, api: BoardApi) => [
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
