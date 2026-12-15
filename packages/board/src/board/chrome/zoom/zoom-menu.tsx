import * as React from "react";
import { BoardZoom } from "../../parts";
import { MinusIcon, PlusIcon } from "../../icons/icons";
import type { BoardApi, BoardState } from "./types";

export function ZoomMenu({
  state,
  api,
  onClose,
}: {
  state: BoardState;
  api: BoardApi;
  onClose: () => void;
}) {
  return (
    <div className="board-zoom-menu" role="menu">
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          api.viewport.zoomBy(1 / 1.2);
          onClose();
        }}
      >
        {MinusIcon}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          api.viewport.zoomBy(1.2);
          onClose();
        }}
      >
        {PlusIcon}
      </button>
      <span className="board-view-menu-sep" />
      {[0.5, 1, 2].map(zoom => (
        <button
          type="button"
          role="menuitemradio"
          aria-checked={Math.abs(state.viewport.zoom - zoom) < 0.01}
          key={zoom}
          onClick={() => {
            api.viewport.zoomTo(zoom);
            onClose();
          }}
        >
          <span>{Math.round(zoom * 100)}%</span>
        </button>
      ))}
    </div>
  );
}

export function ZoomControl({
  state,
  api,
  open,
  onToggle,
  onClose,
}: {
  state: BoardState;
  api: BoardApi;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  return (
    <div className="board-zoom-group">
      <button
        type="button"
        className="board-zoom-trigger"
        aria-label="Zoom"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onToggle}
      >
        <BoardZoom className="board-zoom-trigger-value" />
        <span className="board-zoom-caret" aria-hidden="true" />
      </button>
      {open ? <ZoomMenu state={state} api={api} onClose={onClose} /> : null}
    </div>
  );
}
