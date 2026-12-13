import * as React from "react";
import { BoardConnector } from "../parts";
import type { IBoardSurface } from "./use-board-surface";

type IBoardEdgesProps = { board: IBoardSurface };

const BoardEdgeMarkers = () => (
  <defs>
    <marker
      id="board-cap-arrow"
      viewBox="0 0 10 10"
      refX="10"
      refY="5"
      markerWidth="5"
      markerHeight="5"
      markerUnits="strokeWidth"
      orient="auto-start-reverse"
    >
      <path d="M0 0 L10 5 L0 10 Z" fill="context-stroke" />
    </marker>
    <marker
      id="board-cap-circle"
      viewBox="0 0 10 10"
      refX="5"
      refY="5"
      markerWidth="6"
      markerHeight="6"
      markerUnits="strokeWidth"
      orient="auto-start-reverse"
    >
      <circle cx="5" cy="5" r="4" fill="context-stroke" />
    </marker>
    <marker
      id="board-cap-diamond"
      viewBox="0 0 10 10"
      refX="5"
      refY="5"
      markerWidth="6"
      markerHeight="6"
      markerUnits="strokeWidth"
      orient="auto-start-reverse"
    >
      <path d="M5 0 L10 5 L5 10 L0 5 Z" fill="context-stroke" />
    </marker>
  </defs>
);

const BoardConnectorPaths = ({ board }: IBoardEdgesProps) => (
  <>
    {board.state.doc.connectors.map(connector => (
      <BoardConnector
        key={connector.id}
        value={connector.id}
        className="board-edge"
      />
    ))}
  </>
);

const BoardEdgeHitTargets = ({ board }: IBoardEdgesProps) => (
  <>
    {board.state.doc.connectors.map(connector => (
      <path
        key={`hit-${connector.id}`}
        className="board-edge-hit"
        d={board.api.connectorPath(board.state, connector.id)}
        fill="none"
        onPointerDown={event => {
          event.stopPropagation();
          board.api.selectConnector(connector.id);
        }}
        onDoubleClick={event => {
          event.preventDefault();
          event.stopPropagation();
          board.labels.beginLabel(connector.id, connector.label ?? "");
        }}
      />
    ))}
  </>
);

export function BoardEdges({ board }: IBoardEdgesProps) {
  return (
    <svg className="board-edges" width={4000} height={3000} aria-hidden="true">
      <BoardEdgeMarkers />
      <BoardConnectorPaths board={board} />
      <BoardEdgeHitTargets board={board} />
      {board.state.connecting ? (
        <path
          className="board-edge-draft"
          d={board.api.draftPath(board.state)}
          fill="none"
          markerEnd="url(#board-cap-arrow)"
        />
      ) : null}
    </svg>
  );
}
