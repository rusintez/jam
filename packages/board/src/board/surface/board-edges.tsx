import * as React from "react";
import { registerTouchTap } from "../engine/double-tap";
import { BoardConnector } from "../parts";
import { EDGE_COLORS, EDGE_COLOR_IDS, type ConnectorCap } from "../model";
import type { IBoardSurface } from "./use-board-surface";

type IBoardEdgesProps = { board: IBoardSurface };

const CAP_SHAPES: Record<Exclude<ConnectorCap, "none">, React.ReactNode> = {
  arrow: <path d="M0 0 L10 5 L0 10 Z" />,
  circle: <circle cx="5" cy="5" r="4" />,
  diamond: <path d="M5 0 L10 5 L5 10 L0 5 Z" />,
};

const CAP_REFS: Record<Exclude<ConnectorCap, "none">, string> = {
  arrow: "10",
  circle: "5",
  diamond: "5",
};

export const BoardEdgeMarkers = () => (
  <defs>
    {EDGE_COLOR_IDS.flatMap(color =>
      (Object.keys(CAP_SHAPES) as Exclude<ConnectorCap, "none">[]).map(cap => (
        <marker
          key={`${cap}-${color}`}
          id={`board-cap-${cap}-${color}`}
          viewBox="0 0 10 10"
          refX={CAP_REFS[cap]}
          refY="5"
          markerWidth={cap === "arrow" ? "5" : "6"}
          markerHeight={cap === "arrow" ? "5" : "6"}
          markerUnits="strokeWidth"
          orient="auto-start-reverse"
          fill={EDGE_COLORS[color].stroke}
        >
          {CAP_SHAPES[cap]}
        </marker>
      )),
    )}
    <marker
      id="board-cap-arrow"
      viewBox="0 0 10 10"
      refX="10"
      refY="5"
      markerWidth="5"
      markerHeight="5"
      markerUnits="strokeWidth"
      orient="auto-start-reverse"
      fill="var(--b-accent, #6d5efc)"
    >
      {CAP_SHAPES.arrow}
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
          if (
            registerTouchTap(
              board.api.touch,
              `edge:${connector.id}`,
              event.pointerType,
            )
          ) {
            event.preventDefault();
            board.labels.beginLabel(connector.id, connector.label ?? "");
          }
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
