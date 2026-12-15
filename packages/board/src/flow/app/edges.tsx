import * as React from "react";
import {
  connectorPath,
  edgeKey,
  edgeMidpoint,
  edgePath,
  nodeOfPort,
  portPoint,
} from "../engine";
import type { FlowApi, FlowState, Edge } from "./types";

export function EdgeLine({
  api,
  edge,
  boxes,
  selected,
}: {
  api: FlowApi;
  edge: Edge;
  boxes: FlowState["boxes"];
  selected: boolean;
}) {
  const from = boxes[nodeOfPort(edge.from)];
  const to = boxes[nodeOfPort(edge.to)];
  if (!from || !to) return null;
  const d = edgePath(from, to, edge.style);
  const mid = edgeMidpoint(from, to, edge.style);
  return (
    <g>
      <path
        className="flow-edge__hit"
        d={d}
        onPointerDown={event => {
          event.stopPropagation();
          api.selectEdge(edgeKey(edge));
        }}
      />
      <path
        className="flow-edge__line"
        d={d}
        data-selected={selected ? "" : undefined}
      />
      {selected ? (
        <g
          className="flow-edge__remove"
          role="button"
          aria-label="Delete connection"
          onPointerDown={event => {
            event.stopPropagation();
            api.removeSelected();
          }}
        >
          <circle cx={mid.x} cy={mid.y} r="9" />
          <path
            d={`M ${mid.x - 3} ${mid.y - 3} l 6 6 M ${mid.x + 3} ${mid.y - 3} l -6 6`}
          />
        </g>
      ) : null}
    </g>
  );
}

export function DraftLine({
  connecting,
  boxes,
}: {
  connecting: FlowState["connecting"];
  boxes: FlowState["boxes"];
}) {
  if (!connecting) return null;
  const fromBox = boxes[nodeOfPort(connecting.from)];
  if (!fromBox) return null;
  const a = portPoint(fromBox, "out");
  const toBox = connecting.to ? boxes[nodeOfPort(connecting.to)] : null;
  const b = toBox
    ? portPoint(toBox, "in")
    : { x: connecting.x, y: connecting.y };
  return <path className="flow-edge__draft" d={connectorPath(a, b, "curve")} />;
}
