/* oxlint-disable react/iframe-missing-sandbox */
import * as React from "react";
import type {
  IArtifactAnchor,
  IArtifactComment,
  IArtifactDetail,
} from "@uikit/shell-api/contracts";
import {
  anchorFromViewportPoint,
  clampPercent,
  commentPinPosition,
  EMPTY_PREVIEW_METRICS,
  type ICommentDraft,
  type IPoint,
  type IPreviewMetrics,
} from "../../engine/studio-comments";
import { StudioCommentPopover } from "./StudioCommentPopover";
import type { IDevice } from "./StudioPreviewToolbar";

function PreviewPins({
  comments,
  metrics,
}: {
  comments: readonly IArtifactComment[];
  metrics: IPreviewMetrics | null;
}) {
  return (
    <>
      {comments.map(comment => {
        const position = commentPinPosition(comment.anchor, metrics);
        if (!position) return null;
        return (
          <span
            key={comment.id}
            className="shell-studio-pin"
            data-status={comment.status}
            style={{ left: `${position.left}%`, top: `${position.top}%` }}
            title={comment.body}
          >
            {comment.status === "resolved" ? "✓" : "•"}
          </span>
        );
      })}
    </>
  );
}

function CommentLayer({
  metrics,
  onPlaceComment,
}: {
  metrics: IPreviewMetrics | null;
  onPlaceComment: (anchor: IArtifactAnchor, viewport: IPoint) => void;
}) {
  const placePoint = (point: IPoint, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const clamped = { x: clampPercent(point.x), y: clampPercent(point.y) };
    const effective = metrics ?? EMPTY_PREVIEW_METRICS;
    onPlaceComment(anchorFromViewportPoint(clamped, effective), clamped);
  };
  const place = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    placePoint(
      {
        x: ((event.clientX - rect.left) / rect.width) * 100,
        y: ((event.clientY - rect.top) / rect.height) * 100,
      },
      event.currentTarget,
    );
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
          placePoint({ x: 50, y: 50 }, event.currentTarget);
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
  commentMode: boolean;
  comments: readonly IArtifactComment[];
  metrics: IPreviewMetrics | null;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  requestMetrics: () => void;
  draft: ICommentDraft | null;
  onPlaceComment: (anchor: IArtifactAnchor, viewport: IPoint) => void;
  onSubmitDraft: (body: string) => Promise<void>;
  onCancelDraft: () => void;
};

export function PreviewStage({
  detail,
  previewUrl,
  device,
  frameNonce,
  commentMode,
  comments,
  metrics,
  iframeRef,
  requestMetrics,
  draft,
  onPlaceComment,
  onSubmitDraft,
  onCancelDraft,
}: IPreviewStageProps) {
  const stageRef = React.useRef<HTMLDivElement>(null);
  return (
    <div className="shell-studio-stage-wrap">
      <div className="shell-studio-stage" data-device={device} ref={stageRef}>
        <iframe
          ref={iframeRef}
          key={`${previewUrl}:${frameNonce}`}
          className="shell-studio-frame"
          src={previewUrl}
          title={detail.artifact.title}
          allow="clipboard-read; clipboard-write; fullscreen"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
          onLoad={requestMetrics}
        />
        {commentMode ? (
          <CommentLayer metrics={metrics} onPlaceComment={onPlaceComment} />
        ) : null}
        <PreviewPins comments={comments} metrics={metrics} />
        {draft ? (
          <StudioCommentPopover
            draft={draft}
            metrics={metrics}
            stageRef={stageRef}
            onSubmit={onSubmitDraft}
            onCancel={onCancelDraft}
          />
        ) : null}
      </div>
    </div>
  );
}
