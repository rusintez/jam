import * as React from "react";
import { edgeKey } from "../engine";
import {
  FlowFrame,
  FlowGrid,
  FlowHandle,
  FlowLasso,
  FlowNode,
  FlowPort,
  FlowWorld,
} from "../parts";
import { NODE_ICON } from "./icons";
import { DraftLine, EdgeLine } from "./edges";
import type { FlowApi, FlowState } from "./types";

const HANDLES = ["nw", "ne", "se", "sw"] as const;

const nodeBoxes = (state: FlowState, api: FlowApi) =>
  Object.fromEntries(
    Object.keys(state.boxes).map(id => [id, api.resize.box(state, id)]),
  );

const EdgeLayer = ({
  state,
  api,
  boxes,
}: {
  state: FlowState;
  api: FlowApi;
  boxes: FlowState["boxes"];
}) => (
  <svg className="flow-edges" width={3200} height={2000} aria-hidden="true">
    {state.edges.map(edge => (
      <EdgeLine
        key={edgeKey(edge)}
        api={api}
        edge={edge}
        boxes={boxes}
        selected={state.selectedEdge === edgeKey(edge)}
      />
    ))}
    <DraftLine connecting={state.connecting} boxes={boxes} />
  </svg>
);

const FlowNodeView = ({
  id,
  meta,
  selected,
}: {
  id: string;
  meta: NonNullable<FlowState["meta"][string]>;
  selected: boolean;
}) => (
  <FlowNode value={id} className="flow-node">
    <span className="flow-node__icon" data-kind={meta.kind}>
      {NODE_ICON[meta.kind]}
    </span>
    <span className="flow-node__text">
      <span className="flow-node__title">{meta.title}</span>
      <span className="flow-node__subtitle">{meta.subtitle}</span>
    </span>
    <FlowPort value={`${id}:in`} className="flow-port flow-port--in" />
    <FlowPort value={`${id}:out`} className="flow-port flow-port--out" />
    {HANDLES.map(corner => (
      <FlowHandle
        key={corner}
        id={`${id}-${corner}`}
        box={id}
        handle={corner}
        className="flow-handle"
        tabIndex={selected ? 0 : -1}
        aria-label={`Resize ${meta.title} from the ${corner} corner`}
      />
    ))}
  </FlowNode>
);

const NodeLayer = ({ state }: { state: FlowState }) => (
  <>
    {Object.keys(state.boxes).map(id => {
      const meta = state.meta[id];
      if (!meta) return null;
      return (
        <FlowNodeView
          key={id}
          id={id}
          meta={meta}
          selected={state.selected.includes(id)}
        />
      );
    })}
  </>
);

export const FlowScene = ({
  state,
  api,
}: {
  state: FlowState;
  api: FlowApi;
}) => {
  const boxes = nodeBoxes(state, api);
  return (
    <FlowFrame>
      <FlowGrid className="flow-grid" />
      <FlowWorld className="flow-world">
        <EdgeLayer state={state} api={api} boxes={boxes} />
        <NodeLayer state={state} />
      </FlowWorld>
      <FlowLasso className="flow-lasso" />
    </FlowFrame>
  );
};
