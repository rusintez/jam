import * as React from "react";
import { ObjectView } from "../canvas/object-view";
import { DIAMOND_PATH } from "../canvas/object-content";
import { AdaptiveGrid, AlignmentGuides } from "../chrome/canvas-overlays";
import { CommentPins } from "../comments";
import { ConnectDropMenu } from "../connectors/connect-drop";
import { GapGuides } from "../connectors/context-menu";
import {
  ConnectorMenu,
  ConnectorPathEditor,
  PathSnapGuide,
} from "../connectors/menus";
import { gridWorldSpacing } from "../model";
import { BoardFrame, BoardLasso, BoardWorld } from "../parts";
import { SelectionView } from "../selection/selection-view";
import { BoardEdgeCaps } from "./board-edge-caps";
import { BoardEdgeLabels } from "./board-edge-labels";
import { BoardEdges } from "./board-edges";
import { BoardPresence } from "./board-presence";
import type { IBoardSurface } from "./use-board-surface";

type IBoardCanvasProps = { board: IBoardSurface };

const BoardObjects = ({ board }: IBoardCanvasProps) => (
  <>
    {board.derived.renderedOrder.map(id => {
      const object = board.state.doc.objects[id];
      if (!object) return null;
      return (
        <ObjectView
          key={id}
          id={id}
          object={object}
          editing={board.state.editing === id}
          api={board.api}
        />
      );
    })}
  </>
);

const BoardCreatePreview = ({ state }: { state: IBoardSurface["state"] }) => {
  if (!state.creating) return null;
  if (state.creating.kind === "diamond") {
    return (
      <svg
        className="board-create-diamond"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{
          left: state.creating.x,
          top: state.creating.y,
          width: state.creating.width,
          height: state.creating.height,
        }}
        aria-hidden="true"
      >
        <path
          d={DIAMOND_PATH}
          fill="rgba(109, 94, 252, 0.08)"
          stroke="var(--b-accent)"
          strokeWidth="1.5"
          strokeDasharray="6 5"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  return (
    <div
      className={`board-create-preview board-create-preview--${state.creating.kind}`}
      style={{
        left: state.creating.x,
        top: state.creating.y,
        width: state.creating.width,
        height: state.creating.height,
      }}
    />
  );
};

const CanvasChrome = ({ board }: IBoardCanvasProps) => {
  if (board.ui.chromeHidden) return null;
  return (
    <>
      {board.readOnly ? null : (
        <SelectionView state={board.state} api={board.api} />
      )}
      <ConnectorMenu
        key={board.state.selectedConnector ?? "none"}
        state={board.state}
        api={board.api}
      />
      <ConnectorPathEditor state={board.state} api={board.api} />
      <PathSnapGuide state={board.state} api={board.api} />
      {board.state.reconnecting ? (
        <span
          className="board-path-reconnect"
          style={{
            left: board.state.reconnecting.x,
            top: board.state.reconnecting.y,
          }}
        />
      ) : null}
    </>
  );
};

const CommentPlacer = ({ board }: IBoardCanvasProps) => {
  if (!board.ui.commentMode || !board.canComment) return null;
  return (
    <div
      className="board-comment-placer"
      onPointerDown={event => {
        event.preventDefault();
        event.stopPropagation();
        board.placement.startComment(event.clientX, event.clientY);
        board.ui.setCommentMode(false);
      }}
    />
  );
};

const DropOverlay = ({ phase }: { phase: "idle" | "over" | "loading" }) => {
  if (phase === "idle") return null;
  return (
    <div
      className="board-drop-overlay"
      data-loading={phase === "loading" ? "" : undefined}
    >
      <div className="board-drop-card">
        <span className="board-drop-mark" aria-hidden="true">
          +
        </span>
        <span>
          {phase === "loading" ? "Adding image…" : "Drop images to add"}
        </span>
      </div>
    </div>
  );
};

export function BoardCanvas({ board }: IBoardCanvasProps) {
  return (
    <>
      <BoardFrame className="board-frame">
        <AdaptiveGrid
          zoom={board.derived.zoom}
          x={board.state.viewport.x}
          y={board.state.viewport.y}
          step={gridWorldSpacing(board.derived.zoom)}
        />
        <BoardWorld className="board-world">
          <BoardEdges board={board} />
          <BoardObjects board={board} />
          {board.canComment ? (
            <CommentPins
              threads={
                board.comments.loaded ? board.placement.placedComments : []
              }
              selectedId={board.placement.activeCommentId}
              onSelect={board.placement.focusComment}
            />
          ) : null}
          <BoardEdgeCaps board={board} />
          <BoardPresence board={board} />
          <GapGuides guides={board.state.gapGuides} />
          <ConnectDropMenu state={board.state} api={board.api} />
          <BoardEdgeLabels board={board} />
          <BoardCreatePreview state={board.state} />
          <AlignmentGuides guides={board.state.guides} />
          <CanvasChrome board={board} />
        </BoardWorld>
        <CommentPlacer board={board} />
        <BoardLasso className="board-lasso" />
      </BoardFrame>
      <DropOverlay phase={board.images.dropPhase} />
    </>
  );
}
