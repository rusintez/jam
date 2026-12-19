import * as React from "react";
import type { IArtifactComment, IThreadRun } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import { StudioAgentStatus } from "./StudioAgentStatus";
import { StudioCommentRow } from "./StudioCommentRow";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not update comments";

const useCommentResolve = (
  artifactId: string,
  transport: IShellTransport,
  onChanged: () => void,
) => {
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const resolve = async (comment: IArtifactComment) => {
    if (!transport.updateArtifactComment || busyId) return;
    setBusyId(comment.id);
    setError("");
    try {
      await transport.updateArtifactComment(artifactId, comment.id, {
        status: comment.status === "open" ? "resolved" : "open",
      });
      onChanged();
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      setBusyId(null);
    }
  };
  return { busyId, error, resolve };
};

type IStudioCommentsPanelProps = {
  artifactId: string;
  versionId: string | null;
  comments: readonly IArtifactComment[];
  transport: IShellTransport;
  principal: boolean;
  meId: string;
  agentRun: IThreadRun | null;
  onChanged: () => void;
};

function CommentsHeader({
  comments,
}: {
  comments: readonly IArtifactComment[];
}) {
  const open = comments.filter(item => item.status === "open").length;
  return (
    <div className="shell-studio-comments-head">
      <h3>Comments</h3>
      <span>{open} open</span>
    </div>
  );
}

function CommentList({
  artifactId,
  versionId,
  comments,
  transport,
  principal,
  meId,
  busyId,
  onResolve,
  onChanged,
}: {
  artifactId: string;
  versionId: string | null;
  comments: readonly IArtifactComment[];
  transport: IShellTransport;
  principal: boolean;
  meId: string;
  busyId: string | null;
  onResolve: (comment: IArtifactComment) => void;
  onChanged: () => void;
}) {
  if (comments.length === 0) {
    return (
      <p className="shell-studio-comments-empty">
        No comments yet. Turn on viewport comments and click the preview to add
        one.
      </p>
    );
  }
  return (
    <div className="shell-studio-comments-list">
      {comments.map(comment => (
        <StudioCommentRow
          key={comment.id}
          artifactId={artifactId}
          versionId={versionId}
          comment={comment}
          transport={transport}
          canResolve={principal || comment.authorUserId === meId}
          busy={busyId === comment.id}
          onResolve={() => onResolve(comment)}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
}

export function StudioCommentsPanel({
  artifactId,
  versionId,
  comments,
  transport,
  principal,
  meId,
  agentRun,
  onChanged,
}: IStudioCommentsPanelProps) {
  const resolution = useCommentResolve(artifactId, transport, onChanged);
  return (
    <section className="shell-studio-comments">
      <CommentsHeader comments={comments} />
      <StudioAgentStatus run={agentRun} />
      {resolution.error ? (
        <p className="shell-form-error" role="alert">
          {resolution.error}
        </p>
      ) : null}
      <CommentList
        artifactId={artifactId}
        versionId={versionId}
        comments={comments}
        transport={transport}
        principal={principal}
        meId={meId}
        busyId={resolution.busyId}
        onResolve={comment => void resolution.resolve(comment)}
        onChanged={onChanged}
      />
    </section>
  );
}
