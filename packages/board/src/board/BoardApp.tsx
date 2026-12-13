import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import type { BoardRole, BoardUser, IBoardCloud } from "./app-types";
import { usePart, usePrimitive } from "@ui-sdk/react/primitive";
import { board } from "./board";
import { BoardSurface } from "./surface/board-surface";
import "./board.css";

type BoardState = StateOf<typeof board, "root">;

export type { BoardRole, BoardUser, IBoardCloud } from "./app-types";

export function BoardApp({
  docId,
  cloud,
  role = "owner",
  user,
}: {
  docId?: string;
  cloud?: IBoardCloud;
  role?: BoardRole;
  user?: BoardUser | null;
} = {}) {
  const handle = usePrimitive(board, {});
  const api = handle.api;

  React.useEffect(() => {
    const previous = document.title;
    document.title = "Board — ui-sdk";
    return () => {
      document.title = previous;
    };
  }, []);

  return usePart(
    handle,
    "root",
    {},
    {
      className: role === "viewer" ? "board-root board-readonly" : "board-root",
      children: (state: BoardState) => (
        <BoardSurface
          state={state}
          api={api}
          docId={docId}
          cloud={cloud}
          role={role}
          user={user}
        />
      ),
    },
    "div",
  );
}
