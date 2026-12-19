import * as React from "react";
import type { IArtifactComment } from "@uikit/shell-api/contracts";
import { ReplyIcon } from "lucide-react";
import type { IShellTransport } from "../../transport/types";
import { ReplyComposer } from "./StudioReplyComposer";
import { CommentCard } from "./StudioCommentCard";

function RepliesList({
  replies,
  principal,
  meId,
  busyId,
  replying,
  onResolve,
  onReply,
}: {
  replies: readonly IArtifactComment[];
  principal: boolean;
  meId: string;
  busyId: string | null;
  replying: boolean;
  onResolve: (comment: IArtifactComment) => void;
  onReply: () => void;
}) {
  return (
    <div className="shell-studio-comment-replies-list">
      {replies.map(reply => (
        <CommentCard
          key={reply.id}
          comment={reply}
          compact
          canResolve={principal || reply.authorUserId === meId}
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
  artifactId: string;
  versionId: string | null;
  comment: IArtifactComment;
  replies: readonly IArtifactComment[];
  transport: IShellTransport;
  principal: boolean;
  meId: string;
  busyId: string | null;
  selected: boolean;
  autoReply?: boolean;
  onResolve: (comment: IArtifactComment) => void;
  onChanged: () => void;
};

function ThreadExtras(
  props: IStudioCommentRowProps & {
    repliesOpen: boolean;
    replying: boolean;
    onReply: () => void;
    onReplyClose: () => void;
  },
) {
  return (
    <>
      {props.replies.length > 0 && props.repliesOpen ? (
        <RepliesList
          replies={props.replies}
          principal={props.principal}
          meId={props.meId}
          busyId={props.busyId}
          replying={props.replying}
          onResolve={props.onResolve}
          onReply={props.onReply}
        />
      ) : null}
      {props.replying ? (
        <ReplyComposer
          artifactId={props.artifactId}
          versionId={props.versionId}
          comment={props.comment}
          transport={props.transport}
          onClose={props.onReplyClose}
          onChanged={props.onChanged}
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
        canResolve={
          props.principal || props.comment.authorUserId === props.meId
        }
        busy={props.busyId === props.comment.id}
        selected={props.selected}
      />
      <ThreadExtras
        {...props}
        repliesOpen={repliesOpen}
        replying={replying}
        onReply={openReply}
        onReplyClose={closeReply}
      />
    </div>
  );
}
