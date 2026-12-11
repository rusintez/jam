import { createParts } from "@ui-sdk/react/primitive";
import { board } from "./board";

const {
  Frame,
  Grid,
  World,
  Object: BoardObjectPart,
  Connector,
  Selection,
  Lasso,
  Zoom,
} = createParts(board, {
  frame: "div",
  grid: "div",
  world: "div",
  object: "article",
  connector: "path",
  selection: "div",
  lasso: "div",
  zoom: "span",
});

export {
  Frame as BoardFrame,
  Grid as BoardGrid,
  World as BoardWorld,
  BoardObjectPart as BoardObject,
  Connector as BoardConnector,
  Selection as BoardSelection,
  Lasso as BoardLasso,
  Zoom as BoardZoom,
};
