import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import type { BoardObject } from "../model";
import { toggleToolbarMenu, type ToolbarMenu } from "../toolbar-menu";
import { CodeLanguageMenu } from "./code-language-menu";
import { EditingControls } from "./editing-controls";
import { MarkdownControl } from "./markdown-control";
import { MarkdownFormattingControls } from "./markdown-formatting-controls";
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
  onEdit?: () => void;
};

const SelectionFooter = ({
  api,
  code,
  codeMenuOpen,
  onEdit,
}: ISelectionFooterProps) => (
  <>
    <SelectionActions api={api} onEdit={onEdit} />
    {codeMenuOpen && code.inCode ? (
      <CodeLanguageMenu
        language={code.language}
        onSelect={code.chooseLanguage}
      />
    ) : null}
  </>
);

const markdownTarget = (selected: BoardObject[]) =>
  selected.length === 1 &&
  (selected[0]?.kind === "sticky" || selected[0]?.kind === "text")
    ? selected[0]
    : null;

const MarkdownToggle = ({
  object,
  api,
}: {
  object: BoardObject | null;
  api: BoardApi;
}) =>
  object ? (
    <MarkdownControl
      active={object.markdown !== undefined}
      onToggle={() =>
        api.setMarkdownMode(object.id, object.markdown === undefined)
      }
    />
  ) : null;

const EditingModeControls = ({
  editing,
  markdownEditing,
  activeMenu,
  setActiveMenu,
  code,
}: {
  editing: boolean;
  markdownEditing: boolean;
  activeMenu: ToolbarMenu;
  setActiveMenu: SetToolbarMenu;
  code: ICodeSelection;
}) => {
  if (!editing) return null;
  if (markdownEditing) return <MarkdownFormattingControls />;
  return (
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
  );
};

const editableTarget = (
  selected: BoardObject[],
  editing: boolean,
): BoardObject | null => {
  if (editing || selected.length !== 1) return null;
  const object = selected[0];
  if (
    !object ||
    object.locked ||
    object.kind === "image" ||
    object.kind === "section"
  ) {
    return null;
  }
  return object;
};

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
  const editTarget = editableTarget(selected, editing);
  return (
    <div
      ref={toolbarRef}
      className="board-sel-toolbar"
      onPointerDown={event => event.stopPropagation()}
    >
      <EditingModeControls
        editing={editing}
        markdownEditing={editingObject?.markdown !== undefined}
        activeMenu={activeMenu}
        setActiveMenu={setActiveMenu}
        code={code}
      />
      <MarkdownToggle object={markdownTarget(selected)} api={api} />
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
        onEdit={editTarget ? () => api.beginEdit(editTarget.id) : undefined}
      />
    </div>
  );
};
