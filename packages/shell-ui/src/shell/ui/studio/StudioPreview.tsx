import * as React from "react";
import type {
  IArtifactDetail,
  IArtifactVersion,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import type { IStudioCommentsState } from "./useStudioComments";
import { PreviewStage } from "./StudioPreviewStage";
import { StudioPreviewToolbar, type IDevice } from "./StudioPreviewToolbar";
import { usePreviewBridge } from "./use-preview-bridge";

type IStudioPreviewProps = {
  detail: IArtifactDetail;
  version: IArtifactVersion | null;
  comments: IStudioCommentsState;
  principal: boolean;
  meId: string;
  agentRun: IThreadRun | null;
  onStopRun?: () => void;
  onVersion: (versionId: string) => void;
  onSubmitDraft: (body: string, sendToAgent: boolean) => Promise<void>;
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
  comments: IStudioCommentsState,
) => {
  const [device, setDevice] = React.useState<IDevice>("desktop");
  const [frameNonce, setFrameNonce] = React.useState(0);
  const previewUrl = version?.previewUrl ?? detail.artifact.previewUrl;
  const bridge = usePreviewBridge(
    previewUrl ?? null,
    `${previewUrl ?? ""}:${frameNonce}:${device}`,
    comments.active && !comments.commentMode ? comments.dismiss : null,
  );
  const refresh = () => setFrameNonce(value => value + 1);
  return { device, setDevice, previewUrl, frameNonce, bridge, refresh };
};

export function StudioPreview(props: IStudioPreviewProps) {
  const controller = usePreviewController(
    props.detail,
    props.version,
    props.comments,
  );
  if (!controller.previewUrl) return <PreviewEmpty />;
  return (
    <div className="shell-studio-preview">
      <StudioPreviewToolbar
        detail={props.detail}
        version={props.version}
        device={controller.device}
        comments={props.comments}
        onVersion={props.onVersion}
        onDevice={controller.setDevice}
        onRefresh={controller.refresh}
      />
      <PreviewStage
        {...props}
        {...controller.bridge}
        previewUrl={controller.previewUrl}
        device={controller.device}
        frameNonce={controller.frameNonce}
      />
    </div>
  );
}
