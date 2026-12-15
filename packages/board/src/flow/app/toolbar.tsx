import * as React from "react";
import { FlowContent, FlowTrigger } from "../parts";
import { KIND_LABEL } from "../engine";
import type { EdgeStyle, FlowApi, NodeKind } from "./types";
import {
  CONNECTOR_STYLES,
  FitIcon,
  NODE_ICON,
  KIND_BLURB,
  PlusIcon,
  TidyIcon,
  TrashIcon,
} from "./icons";

export function AddMenu({ api }: { api: FlowApi }) {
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

function StyleControls({
  api,
  edgeStyle,
}: {
  api: FlowApi;
  edgeStyle: EdgeStyle;
}) {
  return (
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
  );
}

function ToolbarActions({
  api,
  disabled,
}: {
  api: FlowApi;
  disabled: boolean;
}) {
  return (
    <>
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
    </>
  );
}

export function Toolbar({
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
          <StyleControls api={api} edgeStyle={edgeStyle} />
        </>
      ) : null}
      <ToolbarActions api={api} disabled={disabled} />
    </div>
  );
}
