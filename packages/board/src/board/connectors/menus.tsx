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
type MenuKey = "start" | "middle" | "end" | "shape" | "color" | null;
type Toggle = (menu: MenuKey) => void;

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

function EdgeTrigger({
  label,
  open,
  onToggle,
  children,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className="board-edge-trigger"
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      title={label}
      data-open={open ? "" : undefined}
      onClick={onToggle}
    >
      {children}
      <span className="board-edge-caret" aria-hidden="true">
        ▾
      </span>
    </button>
  );
}

function EdgeCapMenu({
  side,
  current,
  open,
  toggle,
  choose,
}: {
  side: "start" | "end";
  current: ConnectorCap;
  open: boolean;
  toggle: () => void;
  choose: (cap: ConnectorCap) => void;
}) {
  const label = side === "start" ? "Start cap" : "End cap";
  return (
    <div className="board-edge-menu-group">
      <EdgeTrigger label={label} open={open} onToggle={toggle}>
        <CapIcon cap={current} side={side} />
      </EdgeTrigger>
      {open ? (
        <div className="board-edge-popover" role="menu">
          {CAP_OPTIONS.map(option => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={current === option.value}
              aria-label={`${label} ${option.label}`}
              title={`${label} ${option.label}`}
              onClick={() => choose(option.value)}
            >
              <CapIcon cap={option.value} side={side} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function EdgeDashMenu({
  dashed,
  open,
  toggle,
  choose,
}: {
  dashed: boolean;
  open: boolean;
  toggle: () => void;
  choose: (dashed: boolean) => void;
}) {
  return (
    <div className="board-edge-menu-group">
      <EdgeTrigger label="Line style" open={open} onToggle={toggle}>
        <LineStyleIcon dashed={dashed} />
      </EdgeTrigger>
      {open ? (
        <div className="board-edge-popover" role="menu">
          {[false, true].map(value => (
            <button
              key={String(value)}
              type="button"
              role="menuitemradio"
              aria-checked={dashed === value}
              aria-label={value ? "Dashed line" : "Solid line"}
              title={value ? "Dashed line" : "Solid line"}
              onClick={() => choose(value)}
            >
              <LineStyleIcon dashed={value} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function EdgeShapeMenu({
  join,
  open,
  toggle,
  choose,
}: {
  join: ConnectorJoin;
  open: boolean;
  toggle: () => void;
  choose: (join: ConnectorJoin) => void;
}) {
  const active = JOIN_OPTIONS.find(option => option.value === join);
  return (
    <div className="board-edge-menu-group">
      <EdgeTrigger label="Edge shape" open={open} onToggle={toggle}>
        {active?.icon}
      </EdgeTrigger>
      {open ? (
        <div className="board-edge-popover" role="menu">
          {JOIN_OPTIONS.map(option => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={join === option.value}
              aria-label={`${option.label} edge`}
              title={`${option.label} edge`}
              onClick={() => choose(option.value)}
            >
              {option.icon}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function EdgeColorMenu({
  color,
  open,
  toggle,
  choose,
}: {
  color: keyof typeof EDGE_COLORS;
  open: boolean;
  toggle: () => void;
  choose: (color: keyof typeof EDGE_COLORS) => void;
}) {
  return (
    <div className="board-edge-menu-group">
      <EdgeTrigger label="Edge color" open={open} onToggle={toggle}>
        <span
          className="board-edge-dot"
          style={{ background: EDGE_COLORS[color].stroke }}
        />
      </EdgeTrigger>
      {open ? (
        <div
          className="board-edge-popover board-edge-popover--colors"
          role="menu"
        >
          {[SHAPE_SOLID_COLOR_IDS, SHAPE_TINT_COLOR_IDS].map((row, index) => (
            <div className="board-edge-color-row" key={index}>
              {row.map(item => (
                <button
                  key={item}
                  type="button"
                  className="board-edge-swatch"
                  style={{ background: EDGE_COLORS[item].stroke }}
                  data-active={color === item ? "" : undefined}
                  aria-label={`Edge color ${EDGE_COLORS[item].label}`}
                  title={EDGE_COLORS[item].label}
                  onClick={() => choose(item)}
                />
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ConnectorGroups({
  style,
  openMenu,
  toggle,
  choose,
}: {
  style: ReturnType<typeof connectorStyle>;
  openMenu: MenuKey;
  toggle: Toggle;
  choose: (patch: Parameters<BoardApi["setConnectorStyle"]>[1]) => void;
}) {
  return (
    <>
      <EdgeCapMenu
        side="start"
        current={style.start}
        open={openMenu === "start"}
        toggle={() => toggle("start")}
        choose={start => choose({ start })}
      />
      <EdgeDashMenu
        dashed={style.dash === "dashed"}
        open={openMenu === "middle"}
        toggle={() => toggle("middle")}
        choose={dash => choose({ dash: dash ? "dashed" : "solid" })}
      />
      <EdgeCapMenu
        side="end"
        current={style.end}
        open={openMenu === "end"}
        toggle={() => toggle("end")}
        choose={end => choose({ end })}
      />
      <EdgeShapeMenu
        join={style.join}
        open={openMenu === "shape"}
        toggle={() => toggle("shape")}
        choose={join => choose({ join })}
      />
      <EdgeColorMenu
        color={style.color}
        open={openMenu === "color"}
        toggle={() => toggle("color")}
        choose={color => choose({ color })}
      />
    </>
  );
}

function ConnectorDelete({ id, api }: { id: string; api: BoardApi }) {
  return (
    <button
      type="button"
      className="board-sel-action board-sel-action--danger"
      aria-label="Delete connection"
      title="Delete connection"
      onClick={() => api.deleteConnector(id)}
    >
      {TrashIcon}
    </button>
  );
}

function useConnectorMenuDismiss(
  openMenu: MenuKey,
  ref: React.RefObject<HTMLDivElement | null>,
  close: () => void,
) {
  React.useEffect(() => {
    if (!openMenu) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", close);
    };
  }, [openMenu, ref, close]);
}

const selectedConnector = (state: BoardState, id: string | null) =>
  id ? (state.doc.connectors.find(item => item.id === id) ?? null) : null;

export function ConnectorMenu({
  state,
  api,
}: {
  state: BoardState;
  api: BoardApi;
}) {
  const [openMenu, setOpenMenu] = React.useState<MenuKey>(null);
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const id = state.selectedConnector;
  const connector = selectedConnector(state, id);
  useConnectorMenuDismiss(openMenu, anchorRef, () => setOpenMenu(null));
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
  const toggle: Toggle = menu =>
    setOpenMenu(current => (current === menu ? null : menu));
  const choose = (patch: Parameters<typeof api.setConnectorStyle>[1]) => {
    api.setConnectorStyle(id, patch);
    setOpenMenu(null);
  };
  return (
    <div
      ref={anchorRef}
      className="board-edge-menu-anchor"
      style={{ left: mid.x, top: mid.y }}
    >
      <div
        className="board-edge-menu"
        onPointerDown={event => event.stopPropagation()}
      >
        <ConnectorGroups
          style={style}
          openMenu={openMenu}
          toggle={toggle}
          choose={choose}
        />
        <ConnectorDelete id={id} api={api} />
      </div>
    </div>
  );
}

function PathEndpoints({
  id,
  route,
  api,
}: {
  id: string;
  route: { x: number; y: number }[];
  api: BoardApi;
}) {
  const start = route[0]!;
  const end = route[route.length - 1]!;
  return (
    <>
      {[
        { point: start, side: "from" as const, label: "start" },
        { point: end, side: "to" as const, label: "end" },
      ].map(({ point, side, label }) => (
        <button
          key={side}
          type="button"
          className={`board-path-endpoint${side === "to" ? " board-path-endpoint--end" : ""}`}
          style={{ left: point.x, top: point.y }}
          aria-label={`Move ${label} endpoint`}
          title={`Drag to reattach the ${label}`}
          tabIndex={-1}
          onPointerDown={event => {
            event.preventDefault();
            event.stopPropagation();
            api.startReconnect(id, side, event.nativeEvent);
          }}
        />
      ))}
    </>
  );
}

function PathSegments({
  id,
  route,
  api,
}: {
  id: string;
  route: { x: number; y: number }[];
  api: BoardApi;
}) {
  return (
    <>
      {route.slice(0, -1).map((point, index) => {
        const next = route[index + 1]!;
        const length = Math.hypot(next.x - point.x, next.y - point.y);
        if (length < 18) return null;
        const horizontal = point.y === next.y;
        return (
          <button
            key={`segment-${index}`}
            type="button"
            className={`board-path-segment board-path-segment--${horizontal ? "h" : "v"}`}
            style={{
              left: (point.x + next.x) / 2,
              top: (point.y + next.y) / 2,
            }}
            aria-label={`Move ${horizontal ? "horizontal" : "vertical"} segment`}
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
      })}
    </>
  );
}

function PathJoints({
  id,
  route,
  api,
}: {
  id: string;
  route: { x: number; y: number }[];
  api: BoardApi;
}) {
  return (
    <>
      {route.slice(1, -1).map((point, index) => (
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
      ))}
    </>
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
  return (
    <div className="board-path-editor">
      <PathEndpoints id={id} route={route} api={api} />
      {style.join === "elbow" ? (
        <PathSegments id={id} route={route} api={api} />
      ) : null}
      {style.join === "elbow" ? (
        <PathJoints id={id} route={route} api={api} />
      ) : null}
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
