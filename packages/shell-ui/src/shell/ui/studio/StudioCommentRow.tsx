import * as React from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { IArtifactComment } from "@uikit/shell-api/contracts";
import { CheckIcon, ReplyIcon } from "lucide-react";
import type { IShellTransport } from "../../transport/types";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not add reply";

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

type IReplyState = {
  body: string;
  setBody: (value: string) => void;
  busy: boolean;
  error: string;
  submit: () => Promise<void>;
};

function useReplySubmit(
  artifactId: string,
  versionId: string | null,
  comment: IArtifactComment,
  transport: IShellTransport,
  onClose: () => void,
  onChanged: () => void,
): IReplyState {
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const submittingRef = React.useRef(false);
  const submit = async () => {
    if (!transport.createArtifactComment || !body.trim() || busy) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await transport.createArtifactComment(artifactId, {
        body: body.trim(),
        versionId: versionId ?? undefined,
        parentId: comment.id,
      });
      setBody("");
      onClose();
      onChanged();
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };
  return { body, setBody, busy, error, submit };
}

function ReplyFields({
  comment,
  reply,
  onClose,
}: {
  comment: IArtifactComment;
  reply: IReplyState;
  onClose: () => void;
}) {
  return (
    <>
      <Textarea
        aria-label="Reply to comment"
        placeholder={`Reply to ${comment.authorName}…`}
        rows={2}
        autoFocus
        value={reply.body}
        onChange={event => reply.setBody(event.currentTarget.value)}
      />
      {reply.error ? (
        <p className="shell-form-error" role="alert">
          {reply.error}
        </p>
      ) : null}
      <div className="shell-studio-comment-popover-actions">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={reply.busy}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          variant="default"
          disabled={reply.busy || !reply.body.trim()}
        >
          {reply.busy ? "Sending…" : "Reply"}
        </Button>
      </div>
    </>
  );
}

type IReplyComposerProps = {
  artifactId: string;
  versionId: string | null;
  comment: IArtifactComment;
  transport: IShellTransport;
  onClose: () => void;
  onChanged: () => void;
};

function ReplyComposer({
  artifactId,
  versionId,
  comment,
  transport,
  onClose,
  onChanged,
}: IReplyComposerProps) {
  const reply = useReplySubmit(
    artifactId,
    versionId,
    comment,
    transport,
    onClose,
    onChanged,
  );
  return (
    <form
      className="shell-studio-comment-reply"
      onSubmit={event => {
        event.preventDefault();
        void reply.submit();
      }}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.preventDefault();
          if (!reply.busy) onClose();
        }
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          void reply.submit();
        }
      }}
    >
      <ReplyFields comment={comment} reply={reply} onClose={onClose} />
    </form>
  );
}

function CommentHeader({ comment }: { comment: IArtifactComment }) {
  return (
    <div className="shell-studio-comment-head">
      <strong>{comment.authorName}</strong>
      <span>{timeText(comment.createdAt)}</span>
      {comment.status === "resolved" ? (
        <span className="shell-pill">Resolved</span>
      ) : null}
    </div>
  );
}

function CommentAnchor({ comment }: { comment: IArtifactComment }) {
  const { x, y } = comment.anchor;
  if (x === undefined || y === undefined) return null;
  return (
    <span className="shell-studio-comment-anchor">
      at {x}% / {y}%
    </span>
  );
}

export function StudioCommentRow({
  artifactId,
  versionId,
  comment,
  transport,
  canResolve,
  busy,
  onResolve,
  onChanged,
}: {
  artifactId: string;
  versionId: string | null;
  comment: IArtifactComment;
  transport: IShellTransport;
  canResolve: boolean;
  busy: boolean;
  onResolve: () => void;
  onChanged: () => void;
}) {
  const [replying, setReplying] = React.useState(false);
  return (
    <article
      className="shell-studio-comment"
      data-status={comment.status}
      data-reply={comment.parentId ? "true" : undefined}
    >
      <CommentHeader comment={comment} />
      <p className="shell-studio-comment-body">{comment.body}</p>
      <CommentAnchor comment={comment} />
      <CommentActions
        comment={comment}
        canResolve={canResolve}
        busy={busy}
        onResolve={onResolve}
        onReply={() => setReplying(true)}
      />
      {replying ? (
        <ReplyComposer
          artifactId={artifactId}
          versionId={versionId}
          comment={comment}
          transport={transport}
          onClose={() => setReplying(false)}
          onChanged={onChanged}
        />
      ) : null}
    </article>
  );
}
