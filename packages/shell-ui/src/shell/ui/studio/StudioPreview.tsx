import * as React from "react";
import type {
  IArtifactDetail,
  IArtifactVersion,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import type { IStudioCommentsState } from "./useStudioComments";
import { PreviewStage } from "./StudioPreviewStage";
import type { IDevice } from "./StudioPreviewToolbar";
import { usePreviewBridge } from "./use-preview-bridge";

type IStudioPreviewProps = {
  detail: IArtifactDetail;
  version: IArtifactVersion | null;
  comments: IStudioCommentsState;
  principal: boolean;
  meId: string;
  agentRun: IThreadRun | null;
  onStopRun?: () => void;
  onSubmitDraft: (body: string, sendToAgent: boolean) => Promise<void>;
  device: IDevice;
  frameNonce: number;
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
  device: IDevice,
  frameNonce: number,
) => {
  const previewUrl = version?.previewUrl ?? detail.artifact.previewUrl;
  const bridge = usePreviewBridge(
    previewUrl ?? null,
    `${previewUrl ?? ""}:${frameNonce}:${device}`,
    comments.active && !comments.commentMode ? comments.dismiss : null,
  );
  return { previewUrl, bridge };
};

export function StudioPreview(props: IStudioPreviewProps) {
  const controller = usePreviewController(
    props.detail,
    props.version,
    props.comments,
    props.device,
    props.frameNonce,
  );
  if (!controller.previewUrl) return <PreviewEmpty />;
  return (
    <div className="shell-studio-preview">
      <PreviewStage
        {...props}
        {...controller.bridge}
        previewUrl={controller.previewUrl}
        device={props.device}
        frameNonce={props.frameNonce}
      />
    </div>
  );
}
