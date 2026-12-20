import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import type {
  BoardRole,
  BoardUser,
  IBoardCloud,
  IBoardRuntime,
} from "./app-types";
import type { BoardStateDoc } from "./model";
import { usePart, usePrimitive } from "@ui-sdk/react/primitive";
import { board } from "./board";
import { BoardSurface } from "./surface/board-surface";
import "./board.css";

type BoardState = StateOf<typeof board, "root">;

const useDocumentTitle = (embedded: boolean) => {
  React.useEffect(() => {
    if (embedded) return;
    const previous = document.title;
    document.title = "Board — ui-sdk";
    return () => {
      document.title = previous;
    };
  }, [embedded]);
};

export type {
  BoardRole,
  BoardUser,
  IBoardCloud,
  IBoardCommentEvent,
  IBoardCommentPostOptions,
  IBoardCommentsApi,
  IBoardFeatures,
  IBoardRuntime,
  IBoardVersionsApi,
} from "./app-types";

type IBoardAppProps = {
  docId?: string;
  cloud?: IBoardCloud;
  role?: BoardRole;
  user?: BoardUser | null;
  initialSnapshot?: BoardStateDoc;
  runtime?: IBoardRuntime;
  bottomActions?: React.ReactNode;
  onOpenComments?: () => void;
  onTitleChange?: (title: string) => void;
};

export function BoardApp({
  docId,
  cloud,
  role = "owner",
  user,
  initialSnapshot,
  runtime,
  bottomActions,
  onOpenComments,
  onTitleChange,
}: IBoardAppProps = {}) {
  const handle = usePrimitive(board, {});
  const api = handle.api;
  useDocumentTitle(runtime?.features?.embedded === true);

  React.useEffect(() => {
    if (initialSnapshot) api.replaceSnapshot(initialSnapshot, true);
  }, [api, initialSnapshot]);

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
          runtime={runtime}
          bottomActions={bottomActions}
          onOpenComments={onOpenComments}
          onTitleChange={onTitleChange}
        />
      ),
    },
    "div",
  );
}
