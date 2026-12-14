import * as React from "react";
import { connectorStyle, EDGE_COLORS } from "../model";
import type { IBoardSurface } from "./use-board-surface";

type IBoardEdgeCapsProps = { board: IBoardSurface };

export function BoardEdgeCaps({ board }: IBoardEdgeCapsProps) {
  return (
    <svg
      className="board-edge-caps"
      width={4000}
      height={3000}
      aria-hidden="true"
    >
      {board.state.doc.connectors.map(connector => {
        const style = connectorStyle(connector);
        return (
          <path
            key={`cap-${connector.id}`}
            d={board.api.connectorPath(board.state, connector.id)}
            fill="none"
            stroke={EDGE_COLORS[style.color].stroke}
            strokeOpacity={0}
            strokeWidth={2}
            markerStart={
              style.start === "none"
                ? undefined
                : `url(#board-cap-${style.start}-${style.color})`
            }
            markerEnd={
              style.end === "none"
                ? undefined
                : `url(#board-cap-${style.end}-${style.color})`
            }
          />
        );
      })}
    </svg>
  );
}
