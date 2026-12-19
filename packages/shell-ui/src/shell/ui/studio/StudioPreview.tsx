import * as React from "react";
import type {
  IArtifactAnchor,
  IArtifactComment,
  IArtifactDetail,
  IArtifactVersion,
} from "@uikit/shell-api/contracts";
import type { ICommentDraft, IPoint } from "../../engine/studio-comments";
import { PreviewStage } from "./StudioPreviewStage";
import { StudioPreviewToolbar, type IDevice } from "./StudioPreviewToolbar";
import { usePreviewBridge } from "./use-preview-bridge";

type IStudioPreviewProps = {
  detail: IArtifactDetail;
  version: IArtifactVersion | null;
  comments: readonly IArtifactComment[];
  commentMode: boolean;
  draft: ICommentDraft | null;
  onVersion: (versionId: string) => void;
  onPlaceComment: (anchor: IArtifactAnchor, viewport: IPoint) => void;
  onSubmitDraft: (body: string) => Promise<void>;
  onCancelDraft: () => void;
  onToggleCommentMode: () => void;
};

function PreviewEmpty() {
  return (
    <div className="shell-studio-empty-preview">
      <p>No preview for this artifact yet.</p>
    </div>
  );
}

const usePreviewController = (
  detail: IArtifactDetail,
  version: IArtifactVersion | null,
) => {
  const [device, setDevice] = React.useState<IDevice>("desktop");
  const [frameNonce, setFrameNonce] = React.useState(0);
  const previewUrl = version?.previewUrl ?? detail.artifact.previewUrl;
  const bridge = usePreviewBridge(
    previewUrl ?? null,
    `${previewUrl ?? ""}:${frameNonce}:${device}`,
  );
  const refresh = () => setFrameNonce(value => value + 1);
  return { device, setDevice, previewUrl, frameNonce, bridge, refresh };
};

export function StudioPreview({
  detail,
  version,
  comments,
  commentMode,
  draft,
  onVersion,
  onPlaceComment,
  onSubmitDraft,
  onCancelDraft,
  onToggleCommentMode,
}: IStudioPreviewProps) {
  const controller = usePreviewController(detail, version);
  const { device, setDevice, previewUrl, frameNonce, bridge, refresh } =
    controller;
  if (!previewUrl) return <PreviewEmpty />;
  return (
    <div className="shell-studio-preview">
      <StudioPreviewToolbar
        detail={detail}
        version={version}
        device={device}
        commentMode={commentMode}
        onVersion={onVersion}
        onDevice={setDevice}
        onToggleCommentMode={onToggleCommentMode}
        onRefresh={refresh}
      />
      <PreviewStage
        detail={detail}
        previewUrl={previewUrl}
        device={device}
        frameNonce={frameNonce}
        commentMode={commentMode}
        comments={comments}
        metrics={bridge.metrics}
        iframeRef={bridge.iframeRef}
        requestMetrics={bridge.requestMetrics}
        draft={draft}
        onPlaceComment={onPlaceComment}
        onSubmitDraft={onSubmitDraft}
        onCancelDraft={onCancelDraft}
      />
    </div>
  );
}
