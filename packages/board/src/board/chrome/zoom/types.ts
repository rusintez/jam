import type * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { board } from "../../board";

export type BoardApi = TypesOf<typeof board>["api"];
export type BoardState = StateOf<typeof board, "root">;
export type ViewProps = {
  state: BoardState;
  api: BoardApi;
  onCommand: () => void;
  onExportPng: () => void;
  onExportPdf: () => void;
  exporting: boolean;
  canHistory: boolean;
  showNavigation?: boolean;
  historyOpen: boolean;
  onToggleHistory: () => void;
  compactView?: boolean;
  renderMenuTools?: (onClose: () => void) => React.ReactNode;
};
export type MenuContext = ViewProps & {
  onClose: () => void;
  fullscreen: boolean;
  canFullscreen: boolean;
};
