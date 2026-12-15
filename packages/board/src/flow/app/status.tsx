import * as React from "react";
import type { FlowState } from "./types";

export const FlowStatus = ({
  state,
  selectedCount,
}: {
  state: FlowState;
  selectedCount: number;
}) => (
  <>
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
    <div className="flow-brand">
      <span className="flow-brand__dot" />
      <span className="flow-brand__name">flow canvas</span>
      <span className="flow-brand__meta">built from ui-sdk behaviors</span>
    </div>
  </>
);
