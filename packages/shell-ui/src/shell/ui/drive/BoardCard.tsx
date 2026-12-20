import * as React from "react";
import type { IBoardSummary } from "@uikit/shell-api/contracts";
import { LayoutDashboardIcon, MessageSquareIcon } from "lucide-react";

const roleLabel = (board: IBoardSummary) =>
  board.role === "owner"
    ? "Owner"
    : board.role === "editor"
      ? "Can edit"
      : "View only";

export function BoardCard({
  board,
  onOpen,
}: {
  board: IBoardSummary;
  onOpen: () => void;
}) {
  const comments =
    board.openCommentCount > 0
      ? `${board.openCommentCount} open`
      : board.commentCount > 0
        ? `${board.commentCount} ${board.commentCount === 1 ? "comment" : "comments"}`
        : "No comments";
  return (
    <article className="shell-drive-card">
      <button type="button" className="shell-drive-card-main" onClick={onOpen}>
        <span className="shell-drive-thumb" aria-hidden="true">
          <LayoutDashboardIcon size={22} />
        </span>
        <span className="shell-drive-kind">Jam board</span>
        <strong>{board.title}</strong>
        <span className="shell-drive-meta">
          {roleLabel(board)} · {new Date(board.updatedAt).toLocaleDateString()}
        </span>
        <span className="shell-drive-stats">
          <span>
            <MessageSquareIcon size={11} aria-hidden="true" />
            {comments}
          </span>
        </span>
      </button>
    </article>
  );
}
