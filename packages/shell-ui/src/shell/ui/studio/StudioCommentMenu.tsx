import * as React from "react";
import { ChevronDownIcon, MessageSquarePlusIcon } from "lucide-react";

import type { IStudioCommentsState } from "./useStudioComments";

function CommentMenuPopover({
  commentsCount,
  resolvableOpenCount,
  pinsVisible,
  openAll,
  togglePins,
  resolveAll,
  dismiss,
}: IStudioCommentsState) {
  return (
    <div className="shell-studio-comment-menu-popover" role="menu">
      <button
        type="button"
        role="menuitem"
        className="shell-studio-comment-menu-item"
        data-active=""
        onClick={openAll}
      >
        <span>Show all comments</span>
        <span className="shell-studio-comment-menu-count">{commentsCount}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="shell-studio-comment-menu-item"
        onClick={togglePins}
      >
        {pinsVisible ? "Hide comment pins" : "Show comment pins"}
      </button>
      <button
        type="button"
        role="menuitem"
        className="shell-studio-comment-menu-item"
        disabled={resolvableOpenCount === 0}
        onClick={() => {
          dismiss();
          resolveAll();
        }}
      >
        Resolve all comments
      </button>
    </div>
  );
}

export function StudioCommentMenu({
  comments,
}: {
  comments: IStudioCommentsState;
}) {
  const { menuOpen, dismiss } = comments;
  const rootRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) dismiss();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menuOpen, dismiss]);
  return (
    <div className="shell-studio-comment-menu" ref={rootRef}>
      <button
        type="button"
        className="shell-studio-tool"
        data-active={comments.commentMode}
        onClick={comments.toggleCommentMode}
        aria-pressed={comments.commentMode}
        aria-label="Add viewport comment"
        title="Comment on preview"
      >
        <MessageSquarePlusIcon size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="shell-studio-tool shell-studio-comment-menu-toggle"
        aria-label="Comment options"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={comments.toggleMenu}
      >
        <ChevronDownIcon size={12} aria-hidden="true" />
      </button>
      {menuOpen ? <CommentMenuPopover {...comments} /> : null}
    </div>
  );
}
