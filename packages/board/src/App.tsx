import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { usePart, usePrimitive } from "@ui-sdk/react/primitive";
import {
  connectorPath,
  edgeKey,
  edgeMidpoint,
  edgePath,
  flow,
  KIND_LABEL,
  nodeOfPort,
  portPoint,
  type Edge,
  type EdgeStyle,
  type NodeKind,
} from "./flow/flow";
import {
  FlowContent,
  FlowFrame,
  FlowGrid,
  FlowHandle,
  FlowLasso,
  FlowNode,
  FlowPort,
  FlowTrigger,
  FlowWorld,
  FlowZoom,
} from "./flow/parts";

type FlowApi = TypesOf<typeof flow>["api"];
type FlowState = StateOf<typeof flow, "root">;

const HANDLES = ["nw", "ne", "se", "sw"] as const;

const KIND_BLURB: Record<NodeKind, string> = {
  trigger: "Starts the flow",
  tool: "Calls something",
  agent: "Thinks with a model",
  human: "Waits for a person",
  output: "Saves the result",
};

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const NODE_ICON: Record<NodeKind, React.ReactNode> = {
  trigger: (
    <Icon>
      <path d="M9.2 1.5 3.5 9h3.6l-.9 5.5L12 7H8.2l1-5.5Z" />
    </Icon>
  ),
  tool: (
    <Icon>
      <path d="m4 4.5 3 3-3 3" />
      <path d="M8.5 10.5H12" />
    </Icon>
  ),
  agent: (
    <Icon>
      <path d="M8 1.8 9.3 5.4 12.9 6.7 9.3 8 8 11.6 6.7 8 3.1 6.7 6.7 5.4 8 1.8Z" />
      <path d="m12.4 10.4.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5.5-1.4Z" />
    </Icon>
  ),
  human: (
    <Icon>
      <circle cx="8" cy="5.4" r="2.5" />
      <path d="M3.4 13.2a4.6 4.6 0 0 1 9.2 0" />
    </Icon>
  ),
  output: (
    <Icon>
      <ellipse cx="8" cy="4" rx="4.6" ry="1.9" />
      <path d="M3.4 4v7.8c0 1 2 1.9 4.6 1.9s4.6-.9 4.6-1.9V4" />
      <path d="M3.4 7.9c0 1 2 1.9 4.6 1.9s4.6-.9 4.6-1.9" />
    </Icon>
  ),
};

const PlusIcon = (
  <Icon>
    <path d="M8 3.2v9.6M3.2 8h9.6" />
  </Icon>
);
const MinusIcon = (
  <Icon>
    <path d="M3.2 8h9.6" />
  </Icon>
);
const FitIcon = (
  <Icon>
    <path d="M2.6 6V3.4a.8.8 0 0 1 .8-.8H6M10 2.6h2.6a.8.8 0 0 1 .8.8V6M13.4 10v2.6a.8.8 0 0 1-.8.8H10M6 13.4H3.4a.8.8 0 0 1-.8-.8V10" />
  </Icon>
);
const TidyIcon = (
  <Icon>
    <path d="M2.6 4h3.2M6.4 8h3.2M9.4 12h4" />
    <circle cx="7.4" cy="4" r="1.1" />
    <circle cx="5.2" cy="8" r="1.1" />
    <circle cx="7.2" cy="12" r="1.1" />
  </Icon>
);
const TrashIcon = (
  <Icon>
    <path d="M2.8 4.4h10.4M6 4.4V3.2c0-.4.3-.7.7-.7h2.6c.4 0 .7.3.7.7v1.2M4.2 4.4l.6 8.2c0 .5.4.9.9.9h4.6c.5 0 .9-.4.9-.9l.6-8.2" />
  </Icon>
);
const StraightIcon = (
  <Icon>
    <path d="M2.5 8h11" />
    <circle cx="2.5" cy="8" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="13.5" cy="8" r="1.1" fill="currentColor" stroke="none" />
  </Icon>
);
const CurveIcon = (
  <Icon>
    <path d="M2.5 11.5c4.5 0 4.5-7 11-7" />
    <circle cx="2.5" cy="11.5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="13.5" cy="4.5" r="1.1" fill="currentColor" stroke="none" />
  </Icon>
);
const ElbowIcon = (
  <Icon>
    <path d="M2.5 12.5h5.5V3.5h5.5" />
    <circle cx="2.5" cy="12.5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="13.5" cy="3.5" r="1.1" fill="currentColor" stroke="none" />
  </Icon>
);

const CONNECTOR_STYLES: {
  value: EdgeStyle;
  label: string;
  icon: React.ReactNode;
}[] = [
  { value: "straight", label: "Straight connectors", icon: StraightIcon },
  { value: "curve", label: "Curved connectors", icon: CurveIcon },
  { value: "elbow", label: "Right-angle connectors", icon: ElbowIcon },
];

function AddMenu({ api }: { api: FlowApi }) {
  return (
    <>
      <FlowTrigger className="flow-btn flow-btn--accent">
        {PlusIcon}
        <span>Add step</span>
      </FlowTrigger>
      <FlowContent
        className="flow-menu"
        side="bottom"
        align="start"
        sideOffset={8}
        aria-label="Add a step"
      >
        <p className="flow-menu__label">Add a step</p>
        {(Object.keys(KIND_LABEL) as NodeKind[]).map(kind => (
          <button
            key={kind}
            type="button"
            className="flow-menu__item"
            onClick={() => {
              api.addNode(kind);
              api.closeMenu();
            }}
          >
            <span className="flow-menu__icon" data-kind={kind}>
              {NODE_ICON[kind]}
            </span>
            <span className="flow-menu__text">
              <span>{KIND_LABEL[kind]}</span>
              <span className="flow-menu__hint">{KIND_BLURB[kind]}</span>
            </span>
          </button>
        ))}
      </FlowContent>
    </>
  );
}

function Toolbar({
  api,
  selected,
  selectedEdge,
  edgeStyle,
}: {
  api: FlowApi;
  selected: string[];
  selectedEdge: string | null;
  edgeStyle: EdgeStyle | null;
}) {
  const disabled = selected.length === 0 && !selectedEdge;
  return (
    <div className="flow-toolbar" role="toolbar" aria-label="Canvas actions">
      <AddMenu api={api} />
      {edgeStyle ? (
        <>
          <span className="flow-toolbar__divider" />
          <div className="flow-seg" role="group" aria-label="Connector style">
            {CONNECTOR_STYLES.map(style => (
              <button
                key={style.value}
                type="button"
                className="flow-seg__btn"
                aria-label={style.label}
                aria-pressed={edgeStyle === style.value}
                title={style.label}
                onClick={() => api.setEdgeStyle(style.value)}
              >
                {style.icon}
              </button>
            ))}
          </div>
        </>
      ) : null}
      <span className="flow-toolbar__divider" />
      <button
        type="button"
        className="flow-btn flow-btn--icon"
        onClick={() => api.run("tidy")}
        aria-label="Tidy layout"
        title="Tidy layout"
      >
        {TidyIcon}
      </button>
      <button
        type="button"
        className="flow-btn flow-btn--icon"
        onClick={() => api.run("fit")}
        aria-label="Fit view"
        title="Fit view"
      >
        {FitIcon}
      </button>
      <button
        type="button"
        className="flow-btn flow-btn--icon flow-btn--danger"
        onClick={() => api.run("delete")}
        aria-label="Delete selection"
        title="Delete selection"
        disabled={disabled}
      >
        {TrashIcon}
      </button>
    </div>
  );
}

function EdgeLine({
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

function DraftLine({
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

function HintBar() {
  return (
    <div className="flow-hint">
      <span>
        <kbd>Drag</kbd> select
      </span>
      <span>
        <kbd>Space</kbd>+<kbd>drag</kbd> pan
      </span>
      <span>
        <kbd>Scroll</kbd> pan
      </span>
      <span>
        <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>scroll</kbd> zoom
      </span>
      <span>
        <kbd>Enter</kbd> connect
      </span>
    </div>
  );
}

function ZoomBar({ api }: { api: FlowApi }) {
  return (
    <div className="flow-zoom-bar" role="group" aria-label="Zoom">
      <button
        type="button"
        className="flow-zoom-btn"
        onClick={() => api.run("zoom-out")}
        aria-label="Zoom out"
      >
        {MinusIcon}
      </button>
      <FlowZoom className="flow-zoom-value" />
      <button
        type="button"
        className="flow-zoom-btn"
        onClick={() => api.run("zoom-in")}
        aria-label="Zoom in"
      >
        {PlusIcon}
      </button>
      <span className="flow-zoom-bar__divider" />
      <button
        type="button"
        className="flow-zoom-btn flow-zoom-btn--text"
        onClick={() => api.run("fit")}
      >
        Fit
      </button>
    </div>
  );
}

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
