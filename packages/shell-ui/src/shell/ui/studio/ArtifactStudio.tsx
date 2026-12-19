import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { studioSearch } from "../../engine/studio-preview";
import type {
  IArtifactComment,
  IArtifactDetail,
  IArtifactVersion,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import { StudioDrafts } from "./StudioCommentComposer";
import { StudioCommentsModal } from "./StudioCommentsModal";
import { StudioHeader } from "./StudioHeader";
import { StudioPreview } from "./StudioPreview";
import { StudioPreviewToolbar, type IDevice } from "./StudioPreviewToolbar";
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
  error?: string;
  onClose: () => void;
  onChanged: (updated?: IArtifactComment) => void;
};

const pickVersion = (detail: IArtifactDetail, versionId: string | null) =>
  versionId
    ? detail.versions.find(item => item.id === versionId)
    : (detail.versions[0] ?? null);

const useStudioVersion = (
  { detail, transport, onChanged }: IArtifactStudioProps,
  comments: IStudioCommentsState,
) => {
  const [params, setParams] = useSearchParams();
  const version = pickVersion(detail, params.get("studioVersion"));
  const selectVersion = (next: string | null) => {
    const artifactId = detail.artifact.id;
    const versionId =
      next === detail.artifact.currentVersionId
        ? undefined
        : (next ?? undefined);
    setParams(studioSearch(params.toString(), { artifactId, versionId }), {
      replace: true,
    });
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

function UnavailableVersion({
  onClose,
  onShowLatest,
}: {
  onClose: () => void;
  onShowLatest: () => void;
}) {
  return (
    <>
      <StudioHeader onClose={onClose} />
      <div className="shell-studio-empty">
        <p>This preview version is unavailable.</p>
        <button type="button" onClick={onShowLatest}>
          Show latest version
        </button>
      </div>
    </>
  );
}

function ArtifactPreviewSurface({
  props,
  comments,
  version,
  submitDraft,
  device,
  frameNonce,
}: {
  props: IArtifactStudioProps;
  comments: IStudioCommentsState;
  version: IArtifactVersion | null;
  submitDraft: (body: string, sendToAgent: boolean) => Promise<void>;
  device: IDevice;
  frameNonce: number;
}) {
  return (
    <div className="shell-studio-artifact">
      <StudioPreview
        detail={props.detail}
        version={version}
        onSubmitDraft={submitDraft}
        comments={comments}
        principal={props.principal}
        meId={props.meId}
        agentRun={props.agentRun}
        onStopRun={props.onStopRun}
        device={device}
        frameNonce={frameNonce}
      />
      <StudioModalLayer props={props} comments={comments} version={version} />
    </div>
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
  const [device, setDevice] = React.useState<IDevice>("desktop");
  const [frameNonce, setFrameNonce] = React.useState(0);
  if (studio.version === undefined) {
    return (
      <UnavailableVersion
        onClose={props.onClose}
        onShowLatest={() => studio.selectVersion(null)}
      />
    );
  }
  return (
    <StudioDrafts value={{ drafts, versionId: studio.version?.id }}>
      <StudioPreviewToolbar
        detail={props.detail}
        version={studio.version}
        device={device}
        comments={comments}
        onVersion={studio.selectVersion}
        onDevice={setDevice}
        onRefresh={() => setFrameNonce(value => value + 1)}
        onClose={props.onClose}
      />
      {props.error ? (
        <p className="shell-form-error shell-studio-error" role="alert">
          {props.error}
        </p>
      ) : null}
      <ArtifactPreviewSurface
        props={props}
        comments={comments}
        version={studio.version}
        submitDraft={studio.submitDraft}
        device={device}
        frameNonce={frameNonce}
      />
    </StudioDrafts>
  );
}
