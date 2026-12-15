import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import type { BoardObject } from "../model";
import { BoardSelection } from "../parts";
import type { ToolbarMenu } from "../toolbar-menu";
import type { SetToolbarMenu } from "./selection-types";
import { SelectionControls } from "./selection-controls";
import { SelectionToolbar } from "./selection-toolbar";
import { useCodeSelection } from "./use-code-selection";
import { useToolbarMenuDismiss } from "./use-toolbar-menu-dismiss";

export { ALIGN_OPTIONS } from "./align-menu";
export { ARRANGE_OPTIONS } from "./arrange-menu";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

type ISelectionViewProps = {
  state: BoardState;
  api: BoardApi;
};

const useSelectionMenu = (selectionKey: string) => {
  const [menu, setMenu] = React.useState<{
    selection: string;
    active: ToolbarMenu;
  }>({ selection: selectionKey, active: null });
  const activeMenu = menu.selection === selectionKey ? menu.active : null;
  const setActiveMenu = React.useCallback<SetToolbarMenu>(
    value => {
      setMenu(current => {
        const open = current.selection === selectionKey ? current.active : null;
        return {
          selection: selectionKey,
          active: typeof value === "function" ? value(open) : value,
        };
      });
    },
    [selectionKey],
  );
  return { activeMenu, setActiveMenu };
};

export const SelectionView = ({ state, api }: ISelectionViewProps) => {
  const { activeMenu, setActiveMenu } = useSelectionMenu(
    state.selected.join(","),
  );
  useToolbarMenuDismiss(activeMenu, setActiveMenu);
  const code = useCodeSelection(state.editing, api, setActiveMenu);
  const selected = state.selected
    .map(id => state.doc.objects[id])
    .filter((object): object is BoardObject => Boolean(object));
  if (!selected.length || selected.every(object => object.locked)) return null;
  return (
    <BoardSelection className="board-selection">
      <SelectionControls
        api={api}
        showAnchors={state.selected.length === 1 && !state.editing}
      />
      <SelectionToolbar
        state={state}
        api={api}
        selected={selected}
        activeMenu={activeMenu}
        setActiveMenu={setActiveMenu}
        code={code}
      />
    </BoardSelection>
  );
};
