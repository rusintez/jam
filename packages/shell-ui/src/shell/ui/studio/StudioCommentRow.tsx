import * as React from "react";
import { ReplyIcon } from "lucide-react";
import type { IStudioComment } from "../../engine/studio-comments";
import { ReplyComposer } from "./StudioReplyComposer";
import { CommentCard } from "./StudioCommentCard";

function RepliesList({
  replies,
  canResolve,
  busyId,
  replying,
  onResolve,
  onReply,
}: {
  replies: readonly IStudioComment[];
  canResolve: (comment: IStudioComment) => boolean;
  busyId: string | null;
  replying: boolean;
  onResolve: (comment: IStudioComment) => void;
  onReply: () => void;
}) {
  return (
    <div className="shell-studio-comment-replies-list">
      {replies.map(reply => (
        <CommentCard
          key={reply.id}
          comment={reply}
          compact
          canResolve={canResolve(reply)}
          busy={busyId === reply.id}
          onResolve={() => onResolve(reply)}
        />
      ))}
      {!replying ? (
        <button
          type="button"
          className="shell-studio-comment-reply-link shell-studio-comment-reply-link--thread"
          onClick={onReply}
        >
          <ReplyIcon size={12} aria-hidden="true" />
          Reply
        </button>
      ) : null}
    </div>
  );
}

type IStudioCommentRowProps = {
  comment: IStudioComment;
  replies: readonly IStudioComment[];
  canResolve: (comment: IStudioComment) => boolean;
  busyId: string | null;
  selected: boolean;
  autoReply?: boolean;
  onResolve: (comment: IStudioComment) => void;
  onReply: (
    comment: IStudioComment,
    body: string,
    sendToAgent: boolean,
  ) => Promise<void>;
};

function ThreadExtras(
  props: IStudioCommentRowProps & {
    repliesOpen: boolean;
    replying: boolean;
    openReply: () => void;
    onReplyClose: () => void;
  },
) {
  return (
    <>
      {props.replies.length > 0 && props.repliesOpen ? (
        <RepliesList
          replies={props.replies}
          canResolve={props.canResolve}
          busyId={props.busyId}
          replying={props.replying}
          onResolve={props.onResolve}
          onReply={props.openReply}
        />
      ) : null}
      {props.replying ? (
        <ReplyComposer
          comment={props.comment}
          onSubmit={(body, sendToAgent) =>
            props.onReply(props.comment, body, sendToAgent)
          }
          onClose={props.onReplyClose}
        />
      ) : null}
    </>
  );
}

const useReplies = (props: IStudioCommentRowProps) => {
  const [repliesOverride, setRepliesOverride] = React.useState<boolean | null>(
    null,
  );
  const [replying, setReplying] = React.useState(props.autoReply ?? false);
  const repliesOpen =
    repliesOverride ??
    ((props.selected || Boolean(props.autoReply)) && props.replies.length > 0);
  const openReply = () => {
    setReplying(true);
    setRepliesOverride(true);
  };
  const toggleReplies = () => {
    setRepliesOverride(!repliesOpen);
    setReplying(false);
  };
  return {
    replying,
    repliesOpen,
    openReply,
    toggleReplies,
    closeReply: () => setReplying(false),
  };
};

export function StudioCommentRow(props: IStudioCommentRowProps) {
  const { replying, repliesOpen, openReply, toggleReplies, closeReply } =
    useReplies(props);
  const rowRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (props.selected) rowRef.current?.scrollIntoView({ block: "nearest" });
  }, [props.selected]);
  return (
    <div
      ref={rowRef}
      className="shell-studio-comment-thread"
      data-selected={props.selected ? "true" : undefined}
    >
      <CommentCard
        comment={props.comment}
        replyCount={props.replies.length}
        repliesExpanded={repliesOpen}
        onToggleReplies={toggleReplies}
        onReply={
          replying || (repliesOpen && props.replies.length > 0)
            ? undefined
            : openReply
        }
        onResolve={() => props.onResolve(props.comment)}
        canResolve={props.canResolve(props.comment)}
        busy={props.busyId === props.comment.id}
        selected={props.selected}
      />
      <ThreadExtras
        {...props}
        repliesOpen={repliesOpen}
        replying={replying}
        openReply={openReply}
        onReplyClose={closeReply}
      />
    </div>
  );
}
