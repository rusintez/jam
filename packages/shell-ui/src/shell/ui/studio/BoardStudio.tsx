import * as React from "react";
import { BoardApp } from "@uikit/board";
import { CheckIcon, LinkIcon } from "lucide-react";
import { useLocation } from "react-router-dom";
import type { StateOf } from "@ui-sdk/core";
import type { IBoardSummary } from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { createBoardCloud, createShellBoardRuntime } from "./boardRuntime";
import { StudioHeader } from "./StudioHeader";

type ShellState = StateOf<typeof shell, "root">;

function CopyBoardLinkButton() {
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    await navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      type="button"
      className="shell-studio-tool"
      onClick={() => void copy()}
      aria-label="Copy board link"
      title="Copy board link"
    >
      {copied ? <CheckIcon size={13} /> : <LinkIcon size={13} />}
    </button>
  );
}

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
  const location = useLocation();
  const threadId = state.snapshot?.thread.id;
  const commentThreadId =
    new URLSearchParams(location.search).get("comment") ?? undefined;
  const cloud = React.useMemo(() => createBoardCloud(transport), [transport]);
  const runtime = React.useMemo(
    () => createShellBoardRuntime(transport, { threadId, commentThreadId }),
    [commentThreadId, threadId, transport],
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
        <CopyBoardLinkButton />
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
