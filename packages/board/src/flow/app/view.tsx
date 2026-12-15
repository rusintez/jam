import * as React from "react";
import { edgeKey } from "../engine";
import { FlowScene } from "./scene";
import { FlowStatus } from "./status";
import { Toolbar } from "./toolbar";
import { HintBar, ZoomBar } from "./chrome";
import type { FlowApi, FlowState } from "./types";

export const FlowView = ({
  state,
  api,
}: {
  state: FlowState;
  api: FlowApi;
}) => {
  const selectedCount = state.selected.length;
  const selectedEdge = state.edges.find(
    edge => edgeKey(edge) === state.selectedEdge,
  );
  const edgeStyle = selectedEdge ? (selectedEdge.style ?? "curve") : null;
  return (
    <>
      <FlowScene state={state} api={api} />
      <Toolbar
        api={api}
        selected={state.selected}
        selectedEdge={state.selectedEdge}
        edgeStyle={edgeStyle}
      />
      <HintBar />
      <FlowStatus state={state} selectedCount={selectedCount} />
      <ZoomBar api={api} />
    </>
  );
};
