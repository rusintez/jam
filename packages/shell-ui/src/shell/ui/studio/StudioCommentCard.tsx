import * as React from "react";
import type { IArtifactComment } from "@uikit/shell-api/contracts";
import { CheckIcon, ReplyIcon, SparklesIcon, XIcon } from "lucide-react";
import {
  commentAuthorName,
  commentIsAgent,
  commentWorkingStep,
  relativeCommentTime,
} from "../../engine/studio-comments";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { initials } from "../avatar";
import { StudioThinkingDots } from "./StudioThinkingDots";

const MENTION_RE = /(@[\w][\w.-]*)/g;

function CommentBody({ body }: { body: string }) {
  return (
    <p className="shell-studio-comment-body">
      {body.split(MENTION_RE).map((part, index) =>
        part.startsWith("@") ? (
          <span key={index} className="shell-studio-comment-mention">
            {part}
          </span>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        ),
      )}
    </p>
  );
}

function CommentResolve({
  comment,
  canResolve,
  busy,
  onResolve,
}: {
  comment: IArtifactComment;
  canResolve: boolean;
  busy: boolean;
  onResolve?: () => void;
}) {
  const resolved = comment.status === "resolved";
  const label = resolved ? "Reopen comment" : "Resolve comment";
  if (canResolve && onResolve) {
    return (
      <button
        type="button"
        className="shell-studio-comment-resolve"
        aria-label={label}
        title={label}
        disabled={busy}
        data-resolved={resolved ? "true" : undefined}
        onClick={onResolve}
      >
        <CheckIcon size={16} aria-hidden="true" />
      </button>
    );
  }
  if (!resolved) return null;
  return (
    <span
      className="shell-studio-comment-resolve"
      data-resolved="true"
      aria-label="Resolved"
    >
      <CheckIcon size={16} aria-hidden="true" />
    </span>
  );
}

function CommentFooter({
  replyCount,
  repliesExpanded,
  onToggleReplies,
  onReply,
}: {
  replyCount?: number;
  repliesExpanded?: boolean;
  onToggleReplies?: () => void;
  onReply?: () => void;
}) {
  if (replyCount === undefined || (!replyCount && !onReply)) return null;
  const hasReplies = replyCount > 0;
  const countLabel = `${replyCount} ${replyCount === 1 ? "reply" : "replies"}`;
  return (
    <footer className="shell-studio-comment-foot">
      {hasReplies ? (
        <button
          type="button"
          className="shell-studio-comment-replies"
          aria-expanded={repliesExpanded}
          onClick={onToggleReplies}
        >
          {countLabel}
        </button>
      ) : null}
      {onReply ? (
        <button
          type="button"
          className="shell-studio-comment-reply-link"
          onClick={onReply}
        >
          <ReplyIcon size={12} aria-hidden="true" />
          Reply
        </button>
      ) : null}
    </footer>
  );
}

type ICommentCardProps = {
  comment: IArtifactComment;
  replyCount?: number;
  repliesExpanded?: boolean;
  onToggleReplies?: () => void;
  onReply?: () => void;
  onResolve?: () => void;
  canResolve?: boolean;
  busy?: boolean;
  selected?: boolean;
  compact?: boolean;
  onClose?: () => void;
};

function CommentAvatar({
  comment,
  working,
}: {
  comment: IArtifactComment;
  working: boolean;
}) {
  if (!commentIsAgent(comment)) {
    return (
      <span className="shell-studio-comment-avatar" aria-hidden="true">
        {initials(comment.authorName)}
      </span>
    );
  }
  return (
    <span
      className="shell-studio-comment-avatar shell-studio-comment-avatar--agent"
      data-working={working ? "true" : undefined}
      aria-hidden="true"
    >
      {working ? <StudioThinkingDots /> : <SparklesIcon size={14} />}
    </span>
  );
}

function CommentWorking({ step }: { step: string }) {
  return (
    <p
      className="shell-studio-comment-working"
      role="status"
      aria-live="polite"
    >
      <Shimmer>Working…</Shimmer>
      {step ? (
        <Shimmer className="shell-studio-comment-working-step">{step}</Shimmer>
      ) : null}
    </p>
  );
}

function CommentContent({ comment }: { comment: IArtifactComment }) {
  const workingStep = commentWorkingStep(comment);
  if (workingStep !== null) return <CommentWorking step={workingStep} />;
  return <CommentBody body={comment.body} />;
}

function CommentHeader({
  comment,
  canResolve,
  busy,
  onResolve,
  onClose,
}: ICommentCardProps) {
  return (
    <header className="shell-studio-comment-head">
      <CommentAvatar
        comment={comment}
        working={commentWorkingStep(comment) !== null}
      />
      <strong className="shell-studio-comment-author">
        {commentAuthorName(comment)}
      </strong>
      <span className="shell-studio-comment-time">
        {relativeCommentTime(comment.createdAt)}
      </span>
      <CommentResolve
        comment={comment}
        canResolve={canResolve ?? false}
        busy={busy ?? false}
        onResolve={onResolve}
      />
      {onClose ? (
        <button
          type="button"
          className="shell-studio-comments-close"
          aria-label="Close comment"
          onClick={onClose}
        >
          <XIcon size={16} aria-hidden="true" />
        </button>
      ) : null}
    </header>
  );
}

export function CommentCard(props: ICommentCardProps) {
  const {
    comment,
    compact,
    selected,
    replyCount,
    repliesExpanded,
    onToggleReplies,
    onReply,
  } = props;
  return (
    <article
      className="shell-studio-comment"
      data-status={comment.status}
      data-variant={compact ? "reply" : undefined}
      data-selected={selected ? "true" : undefined}
      data-agent={commentIsAgent(comment) ? "true" : undefined}
    >
      <CommentHeader {...props} />
      {!compact && comment.anchor.text ? (
        <blockquote
          className="shell-studio-comment-target"
          aria-label="Selected text"
          title={comment.anchor.text}
        >
          {comment.anchor.text}
        </blockquote>
      ) : null}
      <CommentContent comment={comment} />
      <CommentFooter
        replyCount={replyCount}
        repliesExpanded={repliesExpanded}
        onToggleReplies={onToggleReplies}
        onReply={onReply}
      />
    </article>
  );
}
