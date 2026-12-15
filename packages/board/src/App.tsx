import * as React from "react";
import { usePart, usePrimitive } from "@ui-sdk/react/primitive";
import { edgeKey, flow } from "./flow/flow";
import {
  FlowFrame,
  FlowGrid,
  FlowHandle,
  FlowLasso,
  FlowNode,
  FlowPort,
  FlowWorld,
} from "./flow/parts";
import type { FlowState } from "./flow/app/types";
import { NODE_ICON } from "./flow/app/icons";
import { Toolbar } from "./flow/app/toolbar";
import { DraftLine, EdgeLine } from "./flow/app/edges";
import { HintBar, ZoomBar } from "./flow/app/chrome";

const HANDLES = ["nw", "ne", "se", "sw"] as const;

export function App() {
  const handle = usePrimitive(flow, {});
  const api = handle.api;

  return usePart(
    handle,
    "root",
    {},
    {
      className: "flow-root",
      children: (state: FlowState) => {
        const selectedCount = state.selected.length;
        const selectedEdge = state.edges.find(
          edge => edgeKey(edge) === state.selectedEdge,
        );
        const edgeStyle = selectedEdge ? (selectedEdge.style ?? "curve") : null;
        const boxes = Object.fromEntries(
          Object.keys(state.boxes).map(id => [id, api.resize.box(state, id)]),
        );
        return (
          <>
            <FlowFrame>
              <FlowGrid className="flow-grid" />
              <FlowWorld className="flow-world">
                <svg
                  className="flow-edges"
                  width={3200}
                  height={2000}
                  aria-hidden="true"
                >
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

                {Object.keys(state.boxes).map(id => {
                  const meta = state.meta[id];
                  if (!meta) return null;
                  const selected = state.selected.includes(id);
                  return (
                    <FlowNode key={id} value={id} className="flow-node">
                      <span className="flow-node__icon" data-kind={meta.kind}>
                        {NODE_ICON[meta.kind]}
                      </span>
                      <span className="flow-node__text">
                        <span className="flow-node__title">{meta.title}</span>
                        <span className="flow-node__subtitle">
                          {meta.subtitle}
                        </span>
                      </span>
                      <FlowPort
                        value={`${id}:in`}
                        className="flow-port flow-port--in"
                      />
                      <FlowPort
                        value={`${id}:out`}
                        className="flow-port flow-port--out"
                      />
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
                })}
              </FlowWorld>
              <FlowLasso className="flow-lasso" />
            </FlowFrame>

            <Toolbar
              api={api}
              selected={state.selected}
              selectedEdge={state.selectedEdge}
              edgeStyle={edgeStyle}
            />
            <HintBar />
            <div className="flow-status">
              <span>{Object.keys(state.boxes).length} steps</span>
              <span className="flow-status__dot" />
              <span>{state.edges.length} links</span>
              {selectedCount > 0 ? (
                <>
                  <span className="flow-status__dot" />
                  <span className="flow-status__selected">
                    {selectedCount} selected
                  </span>
                </>
              ) : null}
            </div>
            <ZoomBar api={api} />
            <div className="flow-brand">
              <span className="flow-brand__dot" />
              <span className="flow-brand__name">flow canvas</span>
              <span className="flow-brand__meta">
                built from ui-sdk behaviors
              </span>
            </div>
          </>
        );
      },
    },
    "div",
  );
}
