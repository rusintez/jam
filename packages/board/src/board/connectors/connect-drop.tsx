import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

function ConnectActions({ api }: { api: BoardApi }) {
  return (
    <div className="board-connect-menu-actions">
      <button
        type="button"
        onClick={() => api.addConnectTarget("sticker")}
        title="Add a sticky note and connect it"
      >
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="2.5" y="2.5" width="11" height="11" rx="2" />
          <path d="M6 5.5h4M6 8h4M6 10.5h2" />
        </svg>
        Sticky
      </button>
      <button
        type="button"
        onClick={() => api.addConnectTarget("shape")}
        title="Add a rectangle and connect it"
      >
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="2.5" y="3.5" width="11" height="9" rx="2" />
        </svg>
        Shape
      </button>
      <button
        type="button"
        onClick={() => api.addConnectTarget("clone")}
        title="Clone the source object and connect it"
      >
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="2.5" y="2.5" width="8" height="8" rx="1.5" />
          <path d="M5.5 13.5h6a2 2 0 0 0 2-2v-6" />
        </svg>
        Clone
      </button>
    </div>
  );
}

export function ConnectDropMenu({
  state,
  api,
}: {
  state: BoardState;
  api: BoardApi;
}) {
  const drop = state.connectDrop;
  if (!drop) return null;
  return (
    <div
      className="board-connect-menu"
      style={{ left: drop.x, top: drop.y }}
      onPointerDown={event => event.stopPropagation()}
    >
      <span className="board-connect-menu-label">Add here</span>
      <div className="board-connect-menu-actions">
        <ConnectActions api={api} />
      </div>
    </div>
  );
}
