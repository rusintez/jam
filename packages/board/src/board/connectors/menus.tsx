import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import {
  EDGE_COLORS,
  SHAPE_SOLID_COLOR_IDS,
  SHAPE_TINT_COLOR_IDS,
  connectorStyle,
  type ConnectorCap,
  type ConnectorJoin,
} from "../model";
import { CapIcon, LineStyleIcon } from "../menus/icons";
import { Icon, TrashIcon } from "../icons/icons";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

/* Moved legacy connector/context menus; split their sections in a follow-up. */
/* oxlint-disable complexity, max-lines-per-function */
export const CAP_OPTIONS: { value: ConnectorCap; label: string }[] = [
  { value: "none", label: "None" },
  { value: "arrow", label: "Arrow" },
  { value: "circle", label: "Circle" },
  { value: "diamond", label: "Diamond" },
];

export const JOIN_OPTIONS: {
  value: ConnectorJoin;
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    value: "straight",
    label: "Straight",
    icon: (
      <Icon>
        <path d="M2.5 13.5 15.5 4.5" />
      </Icon>
    ),
  },
  {
    value: "curve",
    label: "Curve",
    icon: (
      <Icon>
        <path d="M2.5 13.5C8 13.5 10 4.5 15.5 4.5" />
      </Icon>
    ),
  },
  {
    value: "elbow",
    label: "Z",
    icon: (
      <Icon>
        <path d="M2.5 13.5h6V4.5h7" />
      </Icon>
    ),
  },
];

export function ConnectorMenu({
  state,
  api,
}: {
  state: BoardState;
  api: BoardApi;
}) {
  const [openMenu, setOpenMenu] = React.useState<
    "start" | "middle" | "end" | "shape" | "color" | null
  >(null);
  const id = state.selectedConnector;
  const connector = id
    ? state.doc.connectors.find(item => item.id === id)
    : null;
  if (!id || !connector) return null;
  const style = connectorStyle(connector);
  const route = api.connectorRoute(state, id);
  if (route.length < 2) return null;
  const xs = route.map(point => point.x);
  const ys = route.map(point => point.y);
  const mid = {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: Math.min(...ys),
  };
  const join = JOIN_OPTIONS.find(option => option.value === style.join);
  const toggle = (menu: typeof openMenu) =>
    setOpenMenu(current => (current === menu ? null : menu));
  const choose = (patch: Parameters<typeof api.setConnectorStyle>[1]) => {
    api.setConnectorStyle(id, patch);
    setOpenMenu(null);
  };

  return (
    <div className="board-edge-menu-anchor" style={{ left: mid.x, top: mid.y }}>
      <div
        className="board-edge-menu"
        onPointerDown={event => event.stopPropagation()}
      >
        <div className="board-edge-menu-group">
          <button
            type="button"
            className="board-edge-trigger"
            aria-label="Start cap"
            aria-haspopup="menu"
            aria-expanded={openMenu === "start"}
            title="Start cap"
            data-open={openMenu === "start" ? "" : undefined}
            onClick={() => toggle("start")}
          >
            <CapIcon cap={style.start} side="start" />
            <span className="board-edge-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          {openMenu === "start" ? (
            <div className="board-edge-popover" role="menu">
              {CAP_OPTIONS.map(option => (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={style.start === option.value}
                  aria-label={`Start ${option.label}`}
                  title={`Start ${option.label}`}
                  onClick={() => choose({ start: option.value })}
                >
                  <CapIcon cap={option.value} side="start" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="board-edge-menu-group">
          <button
            type="button"
            className="board-edge-trigger"
            aria-label="Line style"
            aria-haspopup="menu"
            aria-expanded={openMenu === "middle"}
            title="Line style"
            data-open={openMenu === "middle" ? "" : undefined}
            onClick={() => toggle("middle")}
          >
            <LineStyleIcon dashed={style.dash === "dashed"} />
            <span className="board-edge-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          {openMenu === "middle" ? (
            <div className="board-edge-popover" role="menu">
              {[false, true].map(dashed => (
                <button
                  key={String(dashed)}
                  type="button"
                  role="menuitemradio"
                  aria-checked={(style.dash === "dashed") === dashed}
                  aria-label={dashed ? "Dashed line" : "Solid line"}
                  title={dashed ? "Dashed line" : "Solid line"}
                  onClick={() => choose({ dash: dashed ? "dashed" : "solid" })}
                >
                  <LineStyleIcon dashed={dashed} />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="board-edge-menu-group">
          <button
            type="button"
            className="board-edge-trigger"
            aria-label="End cap"
            aria-haspopup="menu"
            aria-expanded={openMenu === "end"}
            title="End cap"
            data-open={openMenu === "end" ? "" : undefined}
            onClick={() => toggle("end")}
          >
            <CapIcon cap={style.end} side="end" />
            <span className="board-edge-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          {openMenu === "end" ? (
            <div className="board-edge-popover" role="menu">
              {CAP_OPTIONS.map(option => (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={style.end === option.value}
                  aria-label={`End ${option.label}`}
                  title={`End ${option.label}`}
                  onClick={() => choose({ end: option.value })}
                >
                  <CapIcon cap={option.value} side="end" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="board-edge-menu-group">
          <button
            type="button"
            className="board-edge-trigger"
            aria-label="Edge shape"
            aria-haspopup="menu"
            aria-expanded={openMenu === "shape"}
            title="Edge shape"
            data-open={openMenu === "shape" ? "" : undefined}
            onClick={() => toggle("shape")}
          >
            {join?.icon}
            <span className="board-edge-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          {openMenu === "shape" ? (
            <div className="board-edge-popover" role="menu">
              {JOIN_OPTIONS.map(option => (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={style.join === option.value}
                  aria-label={`${option.label} edge`}
                  title={`${option.label} edge`}
                  onClick={() => choose({ join: option.value })}
                >
                  {option.icon}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="board-edge-menu-group">
          <button
            type="button"
            className="board-edge-trigger"
            aria-label="Edge color"
            aria-haspopup="menu"
            aria-expanded={openMenu === "color"}
            title="Edge color"
            data-open={openMenu === "color" ? "" : undefined}
            onClick={() => toggle("color")}
          >
            <span
              className="board-edge-dot"
              style={{ background: EDGE_COLORS[style.color].stroke }}
            />
            <span className="board-edge-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          {openMenu === "color" ? (
            <div
              className="board-edge-popover board-edge-popover--colors"
              role="menu"
            >
              {[SHAPE_SOLID_COLOR_IDS, SHAPE_TINT_COLOR_IDS].map(
                (row, index) => (
                  <div className="board-edge-color-row" key={index}>
                    {row.map(color => (
                      <button
                        key={color}
                        type="button"
                        className="board-edge-swatch"
                        style={{ background: EDGE_COLORS[color].stroke }}
                        data-active={style.color === color ? "" : undefined}
                        aria-label={`Edge color ${EDGE_COLORS[color].label}`}
                        title={EDGE_COLORS[color].label}
                        onClick={() => choose({ color })}
                      />
                    ))}
                  </div>
                ),
              )}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="board-sel-action board-sel-action--danger"
          aria-label="Delete connection"
          title="Delete connection"
          onClick={() => api.deleteConnector(id)}
        >
          {TrashIcon}
        </button>
      </div>
    </div>
  );
}

export function ConnectorPathEditor({
  state,
  api,
}: {
  state: BoardState;
  api: BoardApi;
}) {
  const id = state.selectedConnector;
  const connector = id
    ? state.doc.connectors.find(item => item.id === id)
    : null;
  if (!id || !connector) return null;
  const style = connectorStyle(connector);
  const route = api.connectorRoute(state, id);
  if (route.length < 2) return null;
  const start = route[0];
  const end = route[route.length - 1];

  return (
    <div className="board-path-editor">
      <button
        type="button"
        className="board-path-endpoint"
        style={{ left: start.x, top: start.y }}
        aria-label="Move start endpoint"
        title="Drag to reattach the start"
        tabIndex={-1}
        onPointerDown={event => {
          event.preventDefault();
          event.stopPropagation();
          api.startReconnect(id, "from", event.nativeEvent);
        }}
      />
      <button
        type="button"
        className="board-path-endpoint board-path-endpoint--end"
        style={{ left: end.x, top: end.y }}
        aria-label="Move end endpoint"
        title="Drag to reattach the end"
        tabIndex={-1}
        onPointerDown={event => {
          event.preventDefault();
          event.stopPropagation();
          api.startReconnect(id, "to", event.nativeEvent);
        }}
      />
      {style.join === "elbow"
        ? route.slice(0, -1).map((point, index) => {
            const next = route[index + 1];
            const length = Math.hypot(next.x - point.x, next.y - point.y);
            if (length < 18) return null;
            const horizontal = point.y === next.y;
            return (
              <button
                key={`segment-${index}`}
                type="button"
                className={`board-path-segment board-path-segment--${
                  horizontal ? "h" : "v"
                }`}
                style={{
                  left: (point.x + next.x) / 2,
                  top: (point.y + next.y) / 2,
                }}
                aria-label={`Move ${
                  horizontal ? "horizontal" : "vertical"
                } segment`}
                title="Drag to move · double-click to merge away"
                tabIndex={-1}
                onPointerDown={event => {
                  event.preventDefault();
                  event.stopPropagation();
                  api.startPathSegment(id, index, event.nativeEvent);
                }}
                onDoubleClick={event => {
                  event.preventDefault();
                  event.stopPropagation();
                  api.removePathSegment(id, index);
                }}
              >
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M6 1.5v9M3.5 4 6 1.5 8.5 4M3.5 8 6 10.5 8.5 8" />
                </svg>
              </button>
            );
          })
        : null}
      {style.join === "elbow"
        ? route.slice(1, -1).map((point, index) => (
            <button
              key={`joint-${index}`}
              type="button"
              className="board-path-joint"
              style={{ left: point.x, top: point.y }}
              aria-label={`Joint ${index + 1}`}
              title="Drag joint · double-click to remove"
              tabIndex={-1}
              onPointerDown={event => {
                event.preventDefault();
                event.stopPropagation();
                api.startPathJoint(id, index + 1, event.nativeEvent);
              }}
              onDoubleClick={event => {
                event.preventDefault();
                event.stopPropagation();
                api.removePathJoint(id, index + 1);
              }}
            />
          ))
        : null}
    </div>
  );
}

export function PathSnapGuide({
  state,
  api,
}: {
  state: BoardState;
  api: BoardApi;
}) {
  const snap = state.pathSnap;
  const id = state.selectedConnector;
  if (!snap || !id) return null;
  const route = api.connectorRoute(state, id);
  if (route.length < 2) return null;
  const xs = route.map(point => point.x);
  const ys = route.map(point => point.y);
  const pad = 80;
  const minX = Math.min(...xs) - pad;
  const maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad;
  const maxY = Math.max(...ys) + pad;
  return (
    <div
      className={`board-path-snap-guide board-path-snap-guide--${snap.axis}`}
      style={
        snap.axis === "x"
          ? { left: snap.value, top: minY, height: maxY - minY }
          : { top: snap.value, left: minX, width: maxX - minX }
      }
    />
  );
}

type ContextAction = {
  label: string;
  disabled?: boolean;
  run: () => void;
};

function ContextMenuSection({
  actions,
  onClose,
}: {
  actions: ContextAction[];
  onClose: () => void;
}) {
  return (
    <>
      {actions.map(action => (
        <button
          key={action.label}
          type="button"
          disabled={action.disabled}
          onClick={() => {
            action.run();
            onClose();
          }}
        >
          {action.label}
        </button>
      ))}
    </>
  );
}

export function ObjectContextMenu({
  state,
  api,
  at,
  onClose,
}: {
  state: BoardState;
  api: BoardApi;
  at: { x: number; y: number };
  onClose: () => void;
}) {
  const selected = state.selected.length > 0;
  const hasGroup = Boolean(
    state.doc.groups?.some(group =>
      group.objectIds.some(id => state.selected.includes(id)),
    ),
  );
  const zActions: ContextAction[] = [
    {
      label: "Bring forward",
      disabled: !selected,
      run: () => api.reorderSelection("forward"),
    },
    {
      label: "Bring to front",
      disabled: !selected,
      run: () => api.reorderSelection("front"),
    },
    {
      label: "Bring backward",
      disabled: !selected,
      run: () => api.reorderSelection("backward"),
    },
    {
      label: "Bring to back",
      disabled: !selected,
      run: () => api.reorderSelection("back"),
    },
  ];
  const editActions: ContextAction[] = [
    { label: "Copy", disabled: !selected, run: () => api.copySelection() },
    { label: "Paste", disabled: !api.canPaste(), run: () => api.paste() },
    {
      label: "Clone",
      disabled: !selected,
      run: () => api.duplicateSelection(),
    },
    {
      label: "Delete",
      disabled: !selected,
      run: () => api.removeSelected(),
    },
  ];
  const allLocked =
    selected &&
    state.selected.every(id => Boolean(state.doc.objects[id]?.locked));
  const anyHidden = Object.values(state.doc.objects).some(o => o.hidden);
  const visibilityActions: ContextAction[] = [
    {
      label: allLocked ? "Unlock" : "Lock",
      disabled: !selected,
      run: () => api.setLocked(!allLocked),
    },
    {
      label: "Hide",
      disabled: !selected,
      run: () => api.setHidden(true),
    },
    {
      label: "Show hidden",
      disabled: !anyHidden,
      run: () => api.showHidden(),
    },
  ];
  const groupActions: ContextAction[] = [
    {
      label: "Group",
      disabled: state.selected.length < 2,
      run: () => api.groupSelection(),
    },
    {
      label: "Ungroup",
      disabled: !hasGroup,
      run: () => api.ungroupSelection(),
    },
  ];
  return (
    <div
      className="board-context-menu"
      style={{ left: at.x, top: at.y }}
      onPointerDown={event => event.stopPropagation()}
    >
      <ContextMenuSection actions={zActions} onClose={onClose} />
      <hr />
      <ContextMenuSection actions={editActions} onClose={onClose} />
      <hr />
      <ContextMenuSection actions={visibilityActions} onClose={onClose} />
      <hr />
      <ContextMenuSection actions={groupActions} onClose={onClose} />
    </div>
  );
}

export function GapGuides({ guides }: { guides: BoardState["gapGuides"] }) {
  if (!guides.length) return null;
  return (
    <>
      {guides.map(guide => {
        const horizontal = guide.axis === "x";
        return (
          <div
            className={`board-gap-guide board-gap-guide--${guide.axis}`}
            key={`${guide.axis}-${guide.x1}-${guide.y1}-${guide.gap}`}
            style={
              horizontal
                ? {
                    left: guide.x1,
                    top: guide.y1,
                    width: Math.max(0, guide.x2 - guide.x1),
                  }
                : {
                    left: guide.x1,
                    top: guide.y1,
                    height: Math.max(0, guide.y2 - guide.y1),
                  }
            }
          />
        );
      })}
    </>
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
    </div>
  );
}
