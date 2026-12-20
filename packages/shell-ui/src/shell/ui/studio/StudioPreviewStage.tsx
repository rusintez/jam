/* oxlint-disable react/iframe-missing-sandbox */
import * as React from "react";
import type {
  IArtifactComment,
  IArtifactDetail,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import {
  anchorFromViewportPoint,
  clampPercent,
  commentAuthorName,
  visibleCommentPin,
  EMPTY_PREVIEW_METRICS,
  type ICommentThread,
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
  threads,
  metrics,
  selectedCommentId,
  onSelectComment,
}: {
  threads: readonly ICommentThread<IArtifactComment>[];
  metrics: IPreviewMetrics | null;
  selectedCommentId: string | null;
  onSelectComment: (commentId: string) => void;
}) {
  return (
    <>
      {threads.map(({ root: comment }) => {
        const position = visibleCommentPin(comment.anchor, metrics);
        if (!position) return null;
        const selected = selectedCommentId === comment.id;
        return (
          <button
            key={comment.id}
            type="button"
            className="shell-studio-pin"
            data-selected={selected ? "true" : undefined}
            style={{ left: `${position.left}%`, top: `${position.top}%` }}
            title={comment.body}
            aria-label={`Comment by ${commentAuthorName(comment)}`}
            aria-pressed={selected}
            onClick={() => onSelectComment(comment.id)}
          >
            <span aria-hidden="true">•</span>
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

function CommentBubbleOverlay(
  props: IPreviewStageProps & {
    stageRef: React.RefObject<HTMLDivElement | null>;
  },
) {
  if (!props.comments.bubbleVisible) return null;
  const selected = props.comments.canvasThreads.find(
    ({ root }) => root.id === props.comments.selectedCommentId,
  );
  if (!selected) return null;
  return (
    <StudioPreviewComment
      comment={selected.root}
      replyCount={selected.replies.length}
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
          threads={props.comments.canvasThreads}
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

const previewOriginOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return "*";
  }
};

const usePreviewHotReload = (
  iframeRef: React.RefObject<HTMLIFrameElement | null>,
  previewUrl: string,
  requestMetrics: () => void,
) => {
  const [initialSrc] = React.useState(previewUrl);
  const latestUrlRef = React.useRef(previewUrl);
  const sendReload = React.useCallback(
    (url: string) => {
      const frame = iframeRef.current?.contentWindow;
      if (!frame) return;
      frame.postMessage(
        { type: "shell-preview:reload", url },
        previewOriginOf(url),
      );
    },
    [iframeRef],
  );
  React.useEffect(() => {
    if (latestUrlRef.current === previewUrl) return;
    latestUrlRef.current = previewUrl;
    sendReload(previewUrl);
  }, [previewUrl, sendReload]);
  const handleLoad = () => {
    requestMetrics();
    if (latestUrlRef.current !== initialSrc) sendReload(latestUrlRef.current);
  };
  return { initialSrc, handleLoad };
};

export function PreviewStage(props: IPreviewStageProps) {
  const stageRef = React.useRef<HTMLDivElement>(null);
  const { initialSrc, handleLoad } = usePreviewHotReload(
    props.iframeRef,
    props.previewUrl,
    props.requestMetrics,
  );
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
          className="shell-studio-frame"
          src={initialSrc}
          title={props.detail.artifact.title}
          allow="clipboard-read; clipboard-write; fullscreen"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
          onLoad={handleLoad}
        />
        <StageOverlays {...props} stageRef={stageRef} />
      </div>
    </div>
  );
}
