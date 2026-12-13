import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import type { BoardObject } from "../model";
import { toggleToolbarMenu, type ToolbarMenu } from "../toolbar-menu";
import { CodeLanguageMenu } from "./code-language-menu";
import { EditingControls } from "./editing-controls";
import { SelectionActions } from "./selection-actions";
import { menuStateOf } from "./selection-menu-state";
import type { SetToolbarMenu } from "./selection-types";
import { StyleControls } from "./style-controls";
import type { ICodeSelection } from "./use-code-selection";
import { useToolbarClamp } from "./use-toolbar-clamp";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

type ISelectionToolbarProps = {
  state: BoardState;
  api: BoardApi;
  selected: BoardObject[];
  activeMenu: ToolbarMenu;
  setActiveMenu: SetToolbarMenu;
  code: ICodeSelection;
};

type ISelectionFooterProps = {
  api: BoardApi;
  code: ICodeSelection;
  codeMenuOpen: boolean;
};

const SelectionFooter = ({
  api,
  code,
  codeMenuOpen,
}: ISelectionFooterProps) => (
  <>
    <SelectionActions api={api} />
    {codeMenuOpen && code.inCode ? (
      <CodeLanguageMenu
        language={code.language}
        onSelect={code.chooseLanguage}
      />
    ) : null}
  </>
);

export const SelectionToolbar = ({
  state,
  api,
  selected,
  activeMenu,
  setActiveMenu,
  code,
}: ISelectionToolbarProps) => {
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  useToolbarClamp(toolbarRef, state.viewport.zoom);
  const menu = menuStateOf(selected);
  const editingObject = state.editing ? state.doc.objects[state.editing] : null;
  const editing = Boolean(editingObject);
  return (
    <div
      ref={toolbarRef}
      className="board-sel-toolbar"
      onPointerDown={event => event.stopPropagation()}
    >
      {editing ? (
        <EditingControls
          linkOpen={activeMenu === "link"}
          onLinkOpen={() => setActiveMenu("link")}
          onLinkClose={() => setActiveMenu(null)}
          codeMenuOpen={activeMenu === "code"}
          onToggleCodeMenu={() =>
            setActiveMenu(current => toggleToolbarMenu(current, "code"))
          }
          code={code}
        />
      ) : null}
      <StyleControls
        menu={menu}
        multi={state.selected.length > 1}
        api={api}
        activeMenu={activeMenu}
        setActiveMenu={setActiveMenu}
      />
      <SelectionFooter
        api={api}
        code={code}
        codeMenuOpen={activeMenu === "code"}
      />
    </div>
  );
};
