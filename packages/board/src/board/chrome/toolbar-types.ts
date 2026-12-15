import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { board } from "../board";
import type { BottomToolId } from "./bottom-layout";

export type BoardApi = TypesOf<typeof board>["api"];
export type BoardState = StateOf<typeof board, "root">;
export type Tool = BoardState["tool"];

export type ToolbarProps = {
  state: BoardState;
  api: BoardApi;
  readOnly: boolean;
  canComment: boolean;
  commentMode: boolean;
  visibleTools?: readonly BottomToolId[];
  onSearchImages: () => void;
  onSearchIcons: () => void;
  onToggleComment: () => void;
  onExitComment: () => void;
};
