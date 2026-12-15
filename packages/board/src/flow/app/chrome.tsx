import * as React from "react";
import { FlowZoom } from "../parts";
import type { FlowApi } from "./types";
import { MinusIcon, PlusIcon } from "./icons";

export function HintBar() {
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

export function ZoomBar({ api }: { api: FlowApi }) {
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
