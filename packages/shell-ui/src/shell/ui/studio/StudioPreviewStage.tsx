/* oxlint-disable react/iframe-missing-sandbox */
import * as React from "react";
import type {
  IArtifactComment,
  IArtifactDetail,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import { CheckIcon } from "lucide-react";
import {
  anchorFromViewportPoint,
  clampPercent,
  visibleCommentPin,
  EMPTY_PREVIEW_METRICS,
  groupCommentThreads,
  type IPoint,
  type IPreviewMetrics,
} from "../../engine/studio-comments";
import type { IStudioCommentsState } from "./useStudioComments";
import { previewTarget } from "./use-preview-bridge";
import { StudioCommentPopover } from "./StudioCommentPopover";
import { StudioPreviewComment } from "./StudioPreviewComment";
import { StudioThinkingPill } from "./StudioThinkingPill";
import type { IDevice } from "./StudioPreviewToolbar";

function PreviewPins({
  comments,
  metrics,
  selectedCommentId,
  onSelectComment,
}: {
  comments: readonly IArtifactComment[];
  metrics: IPreviewMetrics | null;
  selectedCommentId: string | null;
  onSelectComment: (commentId: string) => void;
}) {
  return (
    <>
      {groupCommentThreads(comments).map(({ root: comment }) => {
        const position = visibleCommentPin(comment.anchor, metrics);
        if (!position) return null;
        const selected = selectedCommentId === comment.id;
        return (
          <button
            key={comment.id}
            type="button"
            className="shell-studio-pin"
            data-status={comment.status}
            data-selected={selected ? "true" : undefined}
            style={{ left: `${position.left}%`, top: `${position.top}%` }}
            title={comment.body}
            aria-label={`Comment by ${comment.authorName}`}
            aria-pressed={selected}
            onClick={() => onSelectComment(comment.id)}
          >
            {comment.status === "resolved" ? (
              <CheckIcon size={11} aria-hidden="true" />
            ) : (
              <span aria-hidden="true">•</span>
            )}
          </button>
        );
      })}
    </>
  );
}

function CommentLayer({
  metrics,
  comments,
  iframeRef,
  previewUrl,
}: IPreviewStageProps) {
  const placePoint = (point: IPoint) => {
    const viewport = { x: clampPercent(point.x), y: clampPercent(point.y) };
    comments.placeComment({
      anchor: anchorFromViewportPoint(
        viewport,
        metrics ?? EMPTY_PREVIEW_METRICS,
      ),
      viewport,
      target: previewTarget(
        iframeRef.current?.contentWindow,
        previewUrl,
        point,
      ),
    });
  };
  const place = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    placePoint({
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    });
  };
  return (
    <div
      className="shell-studio-comment-layer"
      onClick={place}
      role="button"
      tabIndex={0}
      aria-label="Click preview to place a comment"
      onKeyDown={event => {
        if (event.key === "Enter" || event.key === " ") {
          placePoint({ x: 50, y: 50 });
        }
      }}
    />
  );
}

type IPreviewStageProps = {
  detail: IArtifactDetail;
  previewUrl: string;
  device: IDevice;
  frameNonce: number;
  comments: IStudioCommentsState;
  needsDismissLayer: boolean;
  metrics: IPreviewMetrics | null;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  requestMetrics: () => void;
  principal: boolean;
  meId: string;
  agentRun: IThreadRun | null;
  onStopRun?: () => void;
  onSubmitDraft: (body: string, sendToAgent: boolean) => Promise<void>;
};

function selectedCommentDetails(
  comments: readonly IArtifactComment[],
  selectedCommentId: string | null,
) {
  if (!selectedCommentId) return null;
  const thread = groupCommentThreads(comments).find(
    item => item.root.id === selectedCommentId,
  );
  return thread
    ? { root: thread.root, replyCount: thread.replies.length }
    : null;
}

function CommentBubbleOverlay(
  props: IPreviewStageProps & {
    stageRef: React.RefObject<HTMLDivElement | null>;
  },
) {
  if (!props.comments.bubbleVisible) return null;
  const selected = selectedCommentDetails(
    props.detail.comments,
    props.comments.selectedCommentId,
  );
  if (!selected) return null;
  return (
    <StudioPreviewComment
      comment={selected.root}
      replyCount={selected.replyCount}
      onClose={props.comments.dismiss}
      metrics={props.metrics}
      stageRef={props.stageRef}
      canResolve={props.principal || selected.root.authorUserId === props.meId}
      busy={props.comments.busyId === selected.root.id}
      onResolve={() => props.comments.resolve(selected.root)}
      onOpenThread={() => props.comments.openThread(selected.root.id)}
      onReply={() => props.comments.openThread(selected.root.id, true)}
    />
  );
}

function StageOverlays(
  props: IPreviewStageProps & {
    stageRef: React.RefObject<HTMLDivElement | null>;
  },
) {
  return (
    <>
      {props.needsDismissLayer ? (
        <button
          type="button"
          className="shell-studio-dismiss"
          data-studio-comment-surface=""
          tabIndex={-1}
          aria-label="Dismiss comments"
          onClick={props.comments.dismiss}
        />
      ) : null}
      {props.comments.commentMode ? <CommentLayer {...props} /> : null}
      {props.comments.pinsVisible ? (
        <PreviewPins
          comments={props.detail.comments}
          metrics={props.metrics}
          selectedCommentId={props.comments.selectedCommentId}
          onSelectComment={props.comments.selectPreview}
        />
      ) : null}
      <CommentBubbleOverlay {...props} />
      {props.comments.draft ? (
        <StudioCommentPopover
          draft={props.comments.draft}
          metrics={props.metrics}
          stageRef={props.stageRef}
          onSubmit={props.onSubmitDraft}
          onCancel={props.comments.dismiss}
        />
      ) : null}
      <StudioThinkingPill run={props.agentRun} onStop={props.onStopRun} />
    </>
  );
}

export function PreviewStage(props: IPreviewStageProps) {
  const stageRef = React.useRef<HTMLDivElement>(null);
  return (
    <div
      className="shell-studio-stage-wrap"
      onClick={event => {
        if (event.target === event.currentTarget) props.comments.dismiss();
      }}
    >
      <div
        className="shell-studio-stage"
        data-device={props.device}
        style={
          {
            "--studio-top-inset": `${props.metrics?.topInset ?? 0}px`,
          } as React.CSSProperties
        }
        ref={stageRef}
      >
        <iframe
          ref={props.iframeRef}
          key={`${props.previewUrl}:${props.frameNonce}`}
          className="shell-studio-frame"
          src={props.previewUrl}
          title={props.detail.artifact.title}
          allow="clipboard-read; clipboard-write; fullscreen"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
          onLoad={props.requestMetrics}
        />
        <StageOverlays {...props} stageRef={stageRef} />
      </div>
    </div>
  );
}
