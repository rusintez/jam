import * as React from "react";
import type { IArtifactDetail } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import { StudioCommentsPanel } from "./StudioCommentsPanel";
import { StudioPreview } from "./StudioPreview";

type IArtifactStudioProps = {
  detail: IArtifactDetail;
  transport: IShellTransport;
  principal: boolean;
  meId: string;
  onChanged: () => void;
};

const pickVersion = (detail: IArtifactDetail, versionId: string | null) =>
  detail.versions.find(item => item.id === versionId) ??
  detail.versions[0] ??
  null;

export function ArtifactStudio({
  detail,
  transport,
  principal,
  meId,
  onChanged,
}: IArtifactStudioProps) {
  const [versionId, setVersionId] = React.useState<string | null>(null);
  const [commentMode, setCommentMode] = React.useState(false);
  const [anchor, setAnchor] = React.useState<{ x: number; y: number } | null>(
    null,
  );
  const version = pickVersion(detail, versionId);
  const placeComment = (x: number, y: number) => {
    setAnchor({ x, y });
    setCommentMode(false);
  };
  const toggleCommentMode = () => {
    setCommentMode(current => !current);
    setAnchor(null);
  };
  return (
    <div className="shell-studio-artifact">
      <StudioPreview
        detail={detail}
        version={version}
        comments={detail.comments}
        commentMode={commentMode}
        onVersion={setVersionId}
        onPlaceComment={placeComment}
        onToggleCommentMode={toggleCommentMode}
      />
      <StudioCommentsPanel
        artifactId={detail.artifact.id}
        versionId={version?.id ?? detail.artifact.currentVersionId}
        comments={detail.comments}
        transport={transport}
        principal={principal}
        meId={meId}
        anchor={anchor}
        onClearAnchor={() => setAnchor(null)}
        onChanged={onChanged}
      />
    </div>
  );
}
