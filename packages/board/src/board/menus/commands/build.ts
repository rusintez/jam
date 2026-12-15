import type { Command } from "../types";
import { cmd, type BoardApi, type BoardState } from "./types";
import { toolCommands, insertCommands } from "./tools";
import { arrangeCommands } from "./arrange";
import { editCommands, viewCommands } from "./edit-view";
import { objectCommands, connectorCommands } from "./objects";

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
