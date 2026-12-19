import * as React from "react";
import type {
  IArtifactDetail,
  IArtifactVersion,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import { StudioDrafts } from "./StudioCommentComposer";
import { StudioCommentsModal } from "./StudioCommentsModal";
import { StudioPreview } from "./StudioPreview";
import {
  useStudioComments,
  type IStudioCommentsState,
} from "./useStudioComments";

type IArtifactStudioProps = {
  detail: IArtifactDetail;
  transport: IShellTransport;
  principal: boolean;
  meId: string;
  agentRun: IThreadRun | null;
  onStopRun?: () => void;
  onChanged: () => void;
};

const pickVersion = (detail: IArtifactDetail, versionId: string | null) =>
  detail.versions.find(item => item.id === versionId) ??
  detail.versions[0] ??
  null;

const useStudioVersion = (
  { detail, transport, onChanged }: IArtifactStudioProps,
  comments: IStudioCommentsState,
) => {
  const [versionId, setVersionId] = React.useState<string | null>(null);
  const version = pickVersion(detail, versionId);
  const selectVersion = (next: string) => {
    setVersionId(next);
    comments.dismiss();
  };
  const { draft } = comments;
  const submitDraft = async (body: string, sendToAgent: boolean) => {
    if (!transport.createArtifactComment || !draft) {
      throw new Error("Comments are unavailable");
    }
    const created = await transport.createArtifactComment(detail.artifact.id, {
      body,
      versionId: version?.id ?? detail.artifact.currentVersionId ?? undefined,
      anchor: { ...draft.anchor, ...(await draft.target) },
      sendToAgent,
    });
    comments.created(created.id);
    onChanged();
  };
  return { version, selectVersion, submitDraft };
};

const useCommentDismissal = ({
  active,
  dismiss,
  commentMode,
  menuOpen,
}: IStudioCommentsState) => {
  React.useEffect(() => {
    if (!active) return;
    const onOutside = (event: Event) => {
      if (commentMode || menuOpen) return;
      if (
        event.target instanceof Element &&
        event.target.closest("[data-studio-comment-surface]")
      )
        return;
      dismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing)
        return;
      event.preventDefault();
      dismiss();
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onOutside, true);
    document.addEventListener("click", onOutside, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("click", onOutside, true);
    };
  }, [active, dismiss, commentMode, menuOpen]);
};

function StudioModalLayer({
  props,
  comments,
  version,
}: {
  props: IArtifactStudioProps;
  comments: IStudioCommentsState;
  version: IArtifactVersion | null;
}) {
  if (!comments.modalOpen) return null;
  return (
    <StudioCommentsModal
      artifactId={props.detail.artifact.id}
      versionId={version?.id ?? props.detail.artifact.currentVersionId}
      comments={props.detail.comments}
      transport={props.transport}
      principal={props.principal}
      meId={props.meId}
      agentRun={props.agentRun}
      selectedCommentId={comments.selectedCommentId}
      focusedThread={comments.focusedThread}
      busyId={comments.busyId}
      resolvingAll={comments.resolvingAll}
      error={comments.error}
      onClose={comments.dismiss}
      onResolve={comments.resolve}
      onResolveAll={comments.resolveAll}
      onSelectComment={comments.select}
      onChanged={props.onChanged}
    />
  );
}

export function ArtifactStudio(props: IArtifactStudioProps) {
  const comments = useStudioComments(
    props.detail.artifact.id,
    props.detail.comments,
    props.transport,
    props.principal,
    props.meId,
    props.onChanged,
  );
  const studio = useStudioVersion(props, comments);
  useCommentDismissal(comments);
  const [drafts] = React.useState(() => new Map<string, string>());
  return (
    <StudioDrafts value={{ drafts, versionId: studio.version?.id }}>
      <div className="shell-studio-artifact">
        <StudioPreview
          detail={props.detail}
          version={studio.version}
          onVersion={studio.selectVersion}
          onSubmitDraft={studio.submitDraft}
          comments={comments}
          principal={props.principal}
          meId={props.meId}
          agentRun={props.agentRun}
          onStopRun={props.onStopRun}
        />
        <StudioModalLayer
          props={props}
          comments={comments}
          version={studio.version}
        />
      </div>
    </StudioDrafts>
  );
}
