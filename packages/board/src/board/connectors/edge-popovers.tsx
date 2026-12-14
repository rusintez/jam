import * as React from "react";
import {
  EDGE_COLORS,
  SHAPE_SOLID_COLOR_IDS,
  SHAPE_TINT_COLOR_IDS,
  type ConnectorCap,
  type ConnectorJoin,
} from "../model";
import { CapIcon, LineStyleIcon } from "../menus/icons";
import { Icon } from "../icons/icons";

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

export function EdgeTrigger({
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

export function EdgeCapMenu({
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

export function EdgeDashMenu({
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

export function EdgeShapeMenu({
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

export function EdgeColorMenu({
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
