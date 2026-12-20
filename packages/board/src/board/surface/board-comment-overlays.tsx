import * as React from "react";
import { CommentThreadPopover, NewCommentPopover } from "../comments";
import type { IBoardSurface } from "./use-board-surface";

type IBoardCommentOverlaysProps = { board: IBoardSurface };

const ActiveCommentPopover = ({ board }: IBoardCommentOverlaysProps) => {
  const active = board.placement.activeComment;
  const user = board.user;
  if (!active || !user) return null;
  return (
    <CommentThreadPopover
      thread={active}
      user={user}
      screen={board.api.viewport.toScreen({ x: active.x, y: active.y })}
      onClose={() => board.placement.setActiveCommentId(null)}
      onReply={async (body, options) => {
        await board.comments.reply(active.id, body, options);
      }}
      onResolve={async () => {
        await board.comments.resolve(active.id);
        board.placement.setActiveCommentId(null);
      }}
      onDelete={async () => {
        await board.comments.remove(active.id);
        board.placement.setActiveCommentId(null);
      }}
      canDelete={active.createdBy === user.id}
      canSendToAgent={board.features.commentAgent}
    />
  );
};

const CommentDraftPopover = ({ board }: IBoardCommentOverlaysProps) => {
  const draft = board.placement.commentDraft;
  const user = board.user;
  if (!draft || !user) return null;
  return (
    <NewCommentPopover
      screen={board.api.viewport.toScreen({ x: draft.x, y: draft.y })}
      user={user}
      onCancel={() => board.placement.setCommentDraft(null)}
      onCreate={async (body, options) => {
        const thread = await board.comments.create(
          draft.x,
          draft.y,
          body,
          draft.objectId
            ? {
                objectId: draft.objectId,
                offsetX: draft.offsetX,
                offsetY: draft.offsetY,
              }
            : undefined,
          options,
        );
        board.placement.setCommentDraft(null);
        board.placement.setActiveCommentId(thread.id);
      }}
      canSendToAgent={board.features.commentAgent}
    />
  );
};

export function BoardCommentOverlays({ board }: IBoardCommentOverlaysProps) {
  return (
    <>
      <ActiveCommentPopover board={board} />
      <CommentDraftPopover board={board} />
    </>
  );
}
