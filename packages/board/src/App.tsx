import * as React from "react";
import { usePart, usePrimitive } from "@ui-sdk/react/primitive";
import { flow } from "./flow/flow";
import type { FlowState } from "./flow/app/types";
import { FlowView } from "./flow/app/view";

export function App() {
  const handle = usePrimitive(flow, {});
  return usePart(
    handle,
    "root",
    {},
    {
      className: "flow-root",
      children: (state: FlowState) => (
        <FlowView state={state} api={handle.api} />
      ),
    },
    "div",
  );
}
