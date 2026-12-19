import * as React from "react";
import type {
  IArtifactAnchor,
  IArtifactDetail,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import type { ICommentDraft, IPoint } from "../../engine/studio-comments";
import { StudioCommentsPanel } from "./StudioCommentsPanel";
import { StudioPreview } from "./StudioPreview";

type IArtifactStudioProps = {
  detail: IArtifactDetail;
  transport: IShellTransport;
  principal: boolean;
  meId: string;
  agentRun: IThreadRun | null;
  onChanged: () => void;
};

const pickVersion = (detail: IArtifactDetail, versionId: string | null) =>
  detail.versions.find(item => item.id === versionId) ??
  detail.versions[0] ??
  null;

const useStudioDraft = (
  detail: IArtifactDetail,
  transport: IShellTransport,
  onChanged: () => void,
) => {
  const [versionId, setVersionId] = React.useState<string | null>(null);
  const [commentMode, setCommentMode] = React.useState(false);
  const [draft, setDraft] = React.useState<ICommentDraft | null>(null);
  const version = pickVersion(detail, versionId);
  const placeComment = (anchor: IArtifactAnchor, viewport: IPoint) => {
    setDraft({ anchor, viewport });
    setCommentMode(false);
  };
  const toggleCommentMode = () => {
    setCommentMode(current => !current);
    setDraft(null);
  };
  const selectVersion = (next: string) => {
    setVersionId(next);
    setDraft(null);
  };
  const submitDraft = async (body: string) => {
    if (!transport.createArtifactComment || !draft) {
      throw new Error("Comments are unavailable");
    }
    await transport.createArtifactComment(detail.artifact.id, {
      body,
      versionId: version?.id ?? detail.artifact.currentVersionId ?? undefined,
      anchor: draft.anchor,
    });
    setDraft(null);
    onChanged();
  };
  return {
    version,
    commentMode,
    draft,
    placeComment,
    toggleCommentMode,
    selectVersion,
    submitDraft,
    clearDraft: () => setDraft(null),
  };
};

export function ArtifactStudio({
  detail,
  transport,
  principal,
  meId,
  agentRun,
  onChanged,
}: IArtifactStudioProps) {
  const studio = useStudioDraft(detail, transport, onChanged);
  return (
    <div className="shell-studio-artifact">
      <StudioPreview
        detail={detail}
        version={studio.version}
        comments={detail.comments}
        commentMode={studio.commentMode}
        draft={studio.draft}
        onVersion={studio.selectVersion}
        onPlaceComment={studio.placeComment}
        onSubmitDraft={studio.submitDraft}
        onCancelDraft={studio.clearDraft}
        onToggleCommentMode={studio.toggleCommentMode}
      />
      <StudioCommentsPanel
        artifactId={detail.artifact.id}
        versionId={studio.version?.id ?? detail.artifact.currentVersionId}
        comments={detail.comments}
        transport={transport}
        principal={principal}
        meId={meId}
        agentRun={agentRun}
        onChanged={onChanged}
      />
    </div>
  );
}
