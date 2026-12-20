import type * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  BoardRole,
  BoardUser,
  IBoardCloud,
  IBoardRuntime,
} from "../app-types";
import type { board } from "../board";

export type BoardApi = TypesOf<typeof board>["api"];
export type BoardState = StateOf<typeof board, "root">;

export type IBoardSurfaceProps = {
  state: BoardState;
  api: BoardApi;
  docId?: string;
  cloud?: IBoardCloud;
  role: BoardRole;
  user?: BoardUser | null;
  runtime?: IBoardRuntime;
  bottomActions?: React.ReactNode;
  onOpenComments?: () => void;
  onTitleChange?: (title: string) => void;
};
