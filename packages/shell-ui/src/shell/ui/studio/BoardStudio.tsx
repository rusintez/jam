import * as React from "react";
import { BoardApp } from "@uikit/board";
import type { StateOf } from "@ui-sdk/core";
import type { IBoardSummary } from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { createBoardCloud, createShellBoardRuntime } from "./boardRuntime";
import { StudioHeader } from "./StudioHeader";

type ShellState = StateOf<typeof shell, "root">;

export function BoardStudio({
  state,
  transport,
  board,
  onClose,
}: {
  state: ShellState;
  transport: IShellTransport;
  board: IBoardSummary;
  onClose: () => void;
}) {
  const cloud = React.useMemo(() => createBoardCloud(transport), [transport]);
  const runtime = React.useMemo(
    () => createShellBoardRuntime(transport),
    [transport],
  );
  const user = state.me?.user
    ? {
        id: state.me.user.id,
        email: state.me.user.email,
        name: state.me.user.name,
        picture: state.me.user.picture,
      }
    : null;
  return (
    <div className="shell-studio-board-wrap">
      <StudioHeader onClose={onClose}>
        <span className="shell-studio-board-title">{board.title}</span>
      </StudioHeader>
      <div className="shell-studio-board">
        <BoardApp
          key={`${board.id}:${board.role}`}
          docId={board.id}
          cloud={cloud}
          role={board.role}
          user={user}
          runtime={runtime}
        />
      </div>
    </div>
  );
}
