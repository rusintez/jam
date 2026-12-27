import * as React from "react";
import { useSearchParams } from "react-router-dom";
import type { IStudioComment } from "../../engine/studio-comments";
import { groupCommentThreads } from "../../engine/studio-comments";
import { studioSearch } from "../../engine/studio-preview";
import type {
  IArtifactComment,
  IArtifactDetail,
  IArtifactSummary,
  IArtifactVersion,
  IBoardSummary,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import { StudioDrafts } from "./StudioCommentComposer";
import { StudioCommentsModal } from "./StudioCommentsModal";
import { StudioCloseButton, StudioHeader } from "./StudioHeader";
import { StudioItemMenu } from "./StudioItemMenu";
import { StudioPreview } from "./StudioPreview";
import { StudioPreviewToolbar, type IDevice } from "./StudioPreviewToolbar";
import {
  useStudioComments,
  type IStudioCommentsState,
} from "./useStudioComments";

type IArtifactStudioProps = {
  detail: IArtifactDetail;
  artifacts: readonly IArtifactSummary[];
  boards: readonly IBoardSummary[];
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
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

type IStudioVersionState = {
  version: IArtifactVersion | null | undefined;
  selectVersion: (versionId: string | null) => void;
  submitDraft: (body: string, sendToAgent: boolean) => Promise<void>;
};

const useStudioVersion = (
  { detail, transport, onChanged }: IArtifactStudioProps,
  comments: IStudioCommentsState,
): IStudioVersionState => {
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
}: IStudioCommentsState) => {
  React.useEffect(() => {
    if (!active) return;
    const onOutside = (event: Event) => {
      if (commentMode) return;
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
  }, [active, dismiss, commentMode]);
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
  const reply = async (
    comment: IStudioComment,
    body: string,
    sendToAgent: boolean,
  ) => {
    if (!props.transport.createArtifactComment) {
      throw new Error("Comments are unavailable");
    }
    await props.transport.createArtifactComment(props.detail.artifact.id, {
      body,
      versionId:
        version?.id ?? props.detail.artifact.currentVersionId ?? undefined,
      parentId: comment.id,
      sendToAgent,
    });
    props.onChanged();
  };
  return (
    <StudioCommentsModal
      comments={props.detail.comments}
      canResolve={comment =>
        props.principal || comment.authorUserId === props.meId
      }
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
      onReply={reply}
    />
  );
}

function StudioError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p className="shell-form-error shell-studio-error" role="alert">
      {error}
    </p>
  );
}

function UnavailableVersion({
  detail,
  artifacts,
  boards,
  onSelectArtifact,
  onSelectBoard,
  onClose,
  onShowLatest,
}: {
  detail: IArtifactDetail;
  artifacts: readonly IArtifactSummary[];
  boards: readonly IBoardSummary[];
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
  onClose: () => void;
  onShowLatest: () => void;
}) {
  return (
    <>
      <StudioHeader>
        <StudioItemMenu
          boards={boards}
          artifacts={artifacts}
          selection={{ kind: "artifact", id: detail.artifact.id }}
          onSelectBoard={onSelectBoard}
          onSelectArtifact={onSelectArtifact}
        />
        <StudioCloseButton onClose={onClose} />
      </StudioHeader>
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
}: {
  props: IArtifactStudioProps;
  comments: IStudioCommentsState;
  version: IArtifactVersion | null;
  submitDraft: (body: string, sendToAgent: boolean) => Promise<void>;
  device: IDevice;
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
      />
      <StudioModalLayer props={props} comments={comments} version={version} />
    </div>
  );
}

const useOpenLinkedComment = (
  allComments: readonly IArtifactComment[],
  comments: IStudioCommentsState,
) => {
  const [params] = useSearchParams();
  const requestedCommentId = params.get("comment");
  const handledCommentRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (
      !requestedCommentId ||
      handledCommentRef.current === requestedCommentId
    ) {
      return;
    }
    const match = groupCommentThreads(allComments).find(
      thread =>
        thread.root.id === requestedCommentId ||
        thread.replies.some(reply => reply.id === requestedCommentId),
    );
    if (!match) return;
    handledCommentRef.current = requestedCommentId;
    comments.openThread(match.root.id);
  }, [allComments, comments, requestedCommentId]);
};

function ArtifactToolbar({
  props,
  comments,
  studio,
  device,
  onDevice,
}: {
  props: IArtifactStudioProps;
  comments: IStudioCommentsState;
  studio: IStudioVersionState;
  device: IDevice;
  onDevice: (device: IDevice) => void;
}) {
  return (
    <StudioPreviewToolbar
      detail={props.detail}
      version={studio.version ?? null}
      device={device}
      comments={comments}
      artifacts={props.artifacts}
      boards={props.boards}
      onVersion={studio.selectVersion}
      onDevice={onDevice}
      onSelectArtifact={props.onSelectArtifact}
      onSelectBoard={props.onSelectBoard}
      onClose={props.onClose}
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
  useOpenLinkedComment(props.detail.comments, comments);
  const studio = useStudioVersion(props, comments);
  useCommentDismissal(comments);
  const [drafts] = React.useState(() => new Map<string, string>());
  const [device, setDevice] = React.useState<IDevice>("desktop");
  if (studio.version === undefined) {
    return (
      <UnavailableVersion
        detail={props.detail}
        artifacts={props.artifacts}
        boards={props.boards}
        onSelectArtifact={props.onSelectArtifact}
        onSelectBoard={props.onSelectBoard}
        onClose={props.onClose}
        onShowLatest={() => studio.selectVersion(null)}
      />
    );
  }
  return (
    <StudioDrafts value={{ drafts, versionId: studio.version?.id }}>
      <ArtifactToolbar
        props={props}
        comments={comments}
        studio={studio}
        device={device}
        onDevice={setDevice}
      />
      <StudioError error={props.error} />
      <ArtifactPreviewSurface
        props={props}
        comments={comments}
        version={studio.version}
        submitDraft={studio.submitDraft}
        device={device}
      />
    </StudioDrafts>
  );
}
