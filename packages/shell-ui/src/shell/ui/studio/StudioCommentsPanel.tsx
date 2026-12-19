import * as React from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { IArtifactComment } from "@uikit/shell-api/contracts";
import { CheckIcon, ReplyIcon } from "lucide-react";
import type { IShellTransport } from "../../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not update comments";

const timeText = (timestamp: number) => {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
};

function CommentActions({
  comment,
  canResolve,
  busy,
  onResolve,
  onReply,
}: {
  comment: IArtifactComment;
  canResolve: boolean;
  busy: boolean;
  onResolve: () => void;
  onReply: () => void;
}) {
  return (
    <div className="shell-studio-comment-actions">
      <button
        type="button"
        className="shell-studio-comment-action"
        onClick={onReply}
      >
        <ReplyIcon size={12} aria-hidden="true" />
        Reply
      </button>
      {comment.status === "open" && canResolve ? (
        <button
          type="button"
          className="shell-studio-comment-action"
          disabled={busy}
          onClick={onResolve}
        >
          <CheckIcon size={12} aria-hidden="true" />
          Resolve
        </button>
      ) : null}
    </div>
  );
}

function CommentRow({
  comment,
  canResolve,
  busy,
  onResolve,
  onReply,
}: {
  comment: IArtifactComment;
  canResolve: boolean;
  busy: boolean;
  onResolve: () => void;
  onReply: () => void;
}) {
  const { x, y } = comment.anchor;
  return (
    <article
      className="shell-studio-comment"
      data-status={comment.status}
      data-reply={comment.parentId ? "true" : undefined}
    >
      <div className="shell-studio-comment-head">
        <strong>{comment.authorName}</strong>
        <span>{timeText(comment.createdAt)}</span>
        {comment.status === "resolved" ? (
          <span className="shell-pill">Resolved</span>
        ) : null}
      </div>
      <p className="shell-studio-comment-body">{comment.body}</p>
      {x !== undefined && y !== undefined ? (
        <span className="shell-studio-comment-anchor">
          at {x}% / {y}%
        </span>
      ) : null}
      <CommentActions
        comment={comment}
        canResolve={canResolve}
        busy={busy}
        onResolve={onResolve}
        onReply={onReply}
      />
    </article>
  );
}

function CommentList({
  comments,
  principal,
  meId,
  busyId,
  onResolve,
  onReply,
}: {
  comments: readonly IArtifactComment[];
  principal: boolean;
  meId: string;
  busyId: string | null;
  onResolve: (comment: IArtifactComment) => void;
  onReply: (comment: IArtifactComment) => void;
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
        <CommentRow
          key={comment.id}
          comment={comment}
          canResolve={principal || comment.authorUserId === meId}
          busy={busyId === comment.id}
          onResolve={() => onResolve(comment)}
          onReply={() => onReply(comment)}
        />
      ))}
    </div>
  );
}

function ComposerNotes({
  replyTo,
  anchor,
  onCancelReply,
}: {
  replyTo: IArtifactComment | null;
  anchor: { x: number; y: number } | null;
  onCancelReply: () => void;
}) {
  return (
    <>
      {replyTo ? (
        <div className="shell-studio-composer-note">
          <span>Replying to {replyTo.authorName}</span>
          <button type="button" onClick={onCancelReply}>
            Cancel reply
          </button>
        </div>
      ) : null}
      {anchor ? (
        <div className="shell-studio-composer-note">
          <span>
            Comment at {anchor.x}% / {anchor.y}%
          </span>
        </div>
      ) : null}
    </>
  );
}

function CommentComposer({
  body,
  replyTo,
  anchor,
  busy,
  onBody,
  onSubmit,
  onCancelReply,
}: {
  body: string;
  replyTo: IArtifactComment | null;
  anchor: { x: number; y: number } | null;
  busy: boolean;
  onBody: (value: string) => void;
  onSubmit: () => void;
  onCancelReply: () => void;
}) {
  return (
    <div className="shell-studio-composer">
      <ComposerNotes
        replyTo={replyTo}
        anchor={anchor}
        onCancelReply={onCancelReply}
      />
      <Textarea
        aria-label="New artifact comment"
        placeholder="Add a comment on the preview…"
        rows={2}
        value={body}
        onChange={event => onBody(event.currentTarget.value)}
      />
      <div className="shell-studio-composer-actions">
        <Button
          variant="default"
          disabled={busy || !body.trim()}
          onClick={onSubmit}
        >
          {busy ? "Sending…" : "Add comment"}
        </Button>
      </div>
    </div>
  );
}

const useCommentSubmit = (
  artifactId: string,
  versionId: string | null,
  transport: IShellTransport,
  anchor: { x: number; y: number } | null,
  onClearAnchor: () => void,
  onChanged: () => void,
) => {
  const [body, setBody] = React.useState("");
  const [replyTo, setReplyTo] = React.useState<IArtifactComment | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const submit = async () => {
    if (!transport.createArtifactComment || !body.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await transport.createArtifactComment(artifactId, {
        body: body.trim(),
        versionId: versionId ?? undefined,
        parentId: replyTo?.id,
        anchor: anchor ?? undefined,
      });
      setBody("");
      setReplyTo(null);
      onClearAnchor();
      onChanged();
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      setBusy(false);
    }
  };
  return { body, setBody, replyTo, setReplyTo, busy, error, submit };
};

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
  anchor: { x: number; y: number } | null;
  onClearAnchor: () => void;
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

export function StudioCommentsPanel({
  artifactId,
  versionId,
  comments,
  transport,
  principal,
  meId,
  anchor,
  onClearAnchor,
  onChanged,
}: IStudioCommentsPanelProps) {
  const submit = useCommentSubmit(
    artifactId,
    versionId,
    transport,
    anchor,
    onClearAnchor,
    onChanged,
  );
  const resolution = useCommentResolve(artifactId, transport, onChanged);
  const error = submit.error || resolution.error;
  return (
    <section className="shell-studio-comments">
      <CommentsHeader comments={comments} />
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <CommentList
        comments={comments}
        principal={principal}
        meId={meId}
        busyId={resolution.busyId}
        onResolve={comment => void resolution.resolve(comment)}
        onReply={comment => submit.setReplyTo(comment)}
      />
      <CommentComposer
        body={submit.body}
        replyTo={submit.replyTo}
        anchor={anchor}
        busy={submit.busy}
        onBody={submit.setBody}
        onSubmit={() => void submit.submit()}
        onCancelReply={() => submit.setReplyTo(null)}
      />
    </section>
  );
}
