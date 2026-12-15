import * as React from "react";
import { BoardCanvas } from "./board-canvas";
import { BoardChrome } from "./board-chrome";
import { BoardOverlays } from "./board-overlays";
import type { IBoardSurfaceProps } from "./board-types";
import { useBoardSurface } from "./use-board-surface";
import { useVisualViewport } from "./use-visual-viewport";
import "../board.css";

export function BoardSurface(props: IBoardSurfaceProps) {
  useVisualViewport();
  const board = useBoardSurface(props);
  return (
    <>
      <BoardCanvas board={board} />
      <BoardChrome board={board} />
      <BoardOverlays board={board} />
    </>
  );
}
