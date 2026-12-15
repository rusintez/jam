import * as React from "react";
import { AgentIcon } from "../../agent-panel";
import { CommentIcon } from "../../comments";
import type { ActionsProps } from "./types";

function AgentAction({ canAgent, agentOpen, onToggleAgent }: ActionsProps) {
  if (!canAgent) return null;
  return (
    <button
      type="button"
      className="board-icon-btn board-agent-button"
      aria-label="Board agent"
      aria-pressed={agentOpen}
      title="Board agent"
      onClick={onToggleAgent}
    >
      <AgentIcon />
    </button>
  );
}

function CommentAction(props: ActionsProps) {
  if (!props.canComment) return null;
  return (
    <button
      type="button"
      className="board-icon-btn board-comments-button"
      aria-label={`Comments (${props.commentCount})`}
      aria-pressed={props.commentsOpen}
      data-unread={props.commentUnread ? "" : undefined}
      title="Comments"
      onClick={props.onToggleComments}
    >
      <CommentIcon />
      {props.commentCount > 0 ? (
        <span
          className="board-comments-count"
          data-large={props.commentCount > 9 ? "" : undefined}
        >
          {props.commentCount > 99 ? "99+" : props.commentCount}
        </span>
      ) : null}
    </button>
  );
}

function ShareAction(props: ActionsProps) {
  return (
    <>
      {props.readOnly ? (
        <span className="board-view-only">View only</span>
      ) : null}
      {props.canShare ? (
        <button
          type="button"
          className="board-share-button"
          onClick={props.onShare}
        >
          Share
        </button>
      ) : null}
    </>
  );
}

export function BoardActions(props: ActionsProps) {
  return (
    <>
      <AgentAction {...props} />
      <CommentAction {...props} />
      <ShareAction {...props} />
    </>
  );
}
