import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { DuplicateIcon, TrashIcon } from "../icons/icons";

type BoardApi = TypesOf<typeof board>["api"];

type ISelectionActionsProps = {
  api: BoardApi;
};

export const SelectionActions = ({ api }: ISelectionActionsProps) => (
  <>
    <button
      type="button"
      className="board-sel-action"
      aria-label="Duplicate selection"
      title="Duplicate (⌘D)"
      onClick={() => api.duplicateSelection()}
    >
      {DuplicateIcon}
    </button>
    <button
      type="button"
      className="board-sel-action board-sel-action--danger"
      aria-label="Delete selection"
      title="Delete"
      onClick={() => api.removeSelected()}
    >
      {TrashIcon}
    </button>
  </>
);
