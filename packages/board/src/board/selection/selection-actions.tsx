import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { DuplicateIcon, EditIcon, TrashIcon } from "../icons/icons";

type BoardApi = TypesOf<typeof board>["api"];

type ISelectionActionsProps = {
  api: BoardApi;
  onEdit?: () => void;
};

export const SelectionActions = ({ api, onEdit }: ISelectionActionsProps) => (
  <>
    {onEdit ? (
      <button
        type="button"
        className="board-sel-action"
        aria-label="Edit text"
        title="Edit text"
        onPointerDown={event => {
          event.preventDefault();
          event.stopPropagation();
          onEdit();
        }}
      >
        {EditIcon}
      </button>
    ) : null}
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
