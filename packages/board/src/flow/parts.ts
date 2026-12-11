import { createParts } from "@ui-sdk/react/primitive";
import { flow } from "./flow";

const {
  Frame,
  Grid,
  World,
  Node,
  Port,
  Handle,
  Lasso,
  Trigger,
  Content,
  Zoom,
} = createParts(flow, {
  frame: "div",
  grid: "div",
  world: "div",
  node: "article",
  port: "span",
  handle: "button",
  lasso: "div",
  trigger: "button",
  content: "div",
  zoom: "span",
});

export {
  Frame as FlowFrame,
  Grid as FlowGrid,
  World as FlowWorld,
  Node as FlowNode,
  Port as FlowPort,
  Handle as FlowHandle,
  Lasso as FlowLasso,
  Trigger as FlowTrigger,
  Content as FlowContent,
  Zoom as FlowZoom,
};
