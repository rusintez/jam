import * as React from "react";
import type {
  IArtifactAnchor,
  IArtifactComment,
} from "@uikit/shell-api/contracts";
import {
  visibleCommentPin,
  commentPopoverPlacement,
  type IPreviewMetrics,
} from "../../engine/studio-comments";
import { CommentCard } from "./StudioCommentCard";

type IStudioPreviewCommentProps = {
  comment: IArtifactComment;
  replyCount: number;
  metrics: IPreviewMetrics | null;
  stageRef: React.RefObject<HTMLDivElement | null>;
  canResolve: boolean;
  busy: boolean;
  onResolve: () => void;
  onOpenThread: () => void;
  onReply: () => void;
  onClose: () => void;
};

const useBubblePosition = (
  stageRef: React.RefObject<HTMLDivElement | null>,
  anchor: IArtifactAnchor,
  metrics: IPreviewMetrics | null,
) => {
  const bubbleRef = React.useRef<HTMLDivElement>(null);
  const [position, setPosition] = React.useState<{
    left: number;
    top: number;
  } | null>(null);
  React.useLayoutEffect(() => {
    const place = () => {
      const stage = stageRef.current;
      const bubble = bubbleRef.current;
      const pin = visibleCommentPin(anchor, metrics);
      if (!stage || !bubble || !pin) return;
      const stageRect = stage.getBoundingClientRect();
      const bubbleRect = bubble.getBoundingClientRect();
      setPosition(
        commentPopoverPlacement({
          point: {
            x: (pin.left / 100) * stageRect.width,
            y: (pin.top / 100) * stageRect.height,
          },
          stage: { width: stageRect.width, height: stageRect.height },
          popover: { width: bubbleRect.width, height: bubbleRect.height },
          gap: 16,
          margin: 10,
          topInset: metrics?.topInset,
        }),
      );
    };
    place();
    if (!stageRef.current || !bubbleRef.current) return;
    const observer = new ResizeObserver(place);
    observer.observe(stageRef.current);
    observer.observe(bubbleRef.current);
    return () => observer.disconnect();
  }, [anchor, metrics, stageRef]);
  return { bubbleRef, position };
};

export function StudioPreviewComment(props: IStudioPreviewCommentProps) {
  const { comment, replyCount, metrics, stageRef, canResolve, busy } = props;
  const { bubbleRef, position } = useBubblePosition(
    stageRef,
    comment.anchor,
    metrics,
  );
  const pin = visibleCommentPin(comment.anchor, metrics);
  if (!pin) return null;
  return (
    <div
      ref={bubbleRef}
      className="shell-studio-comment-float"
      data-studio-comment-surface=""
      style={
        position
          ? { left: position.left, top: position.top }
          : { visibility: "hidden" }
      }
    >
      <CommentCard
        key={comment.id}
        comment={comment}
        onClose={props.onClose}
        replyCount={replyCount}
        onToggleReplies={props.onOpenThread}
        onReply={props.onReply}
        canResolve={canResolve}
        busy={busy}
        onResolve={props.onResolve}
        selected
      />
    </div>
  );
}
