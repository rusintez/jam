import * as React from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  commentAuthorName,
  type IStudioComment,
} from "../../engine/studio-comments";
import {
  AgentSendCheckbox,
  AgentSendTag,
  useAutoSendBreezy,
  useCommentText,
} from "./StudioCommentComposer";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not add reply";

type IReplyState = {
  body: string;
  setBody: (value: string) => void;
  busy: boolean;
  error: string;
  submit: () => Promise<void>;
  cancel: () => void;
};

function useReplySubmit(
  comment: IStudioComment,
  onSubmit: (body: string, sendToAgent: boolean) => Promise<void>,
  onClose: () => void,
  autoSend: boolean,
): IReplyState {
  const { body, edit: setBody, clear } = useCommentText("reply:" + comment.id);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const submittingRef = React.useRef(false);
  const submit = async () => {
    if (!body.trim() || busy) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await onSubmit(body.trim(), autoSend);
      clear();
      onClose();
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };
  const cancel = () => {
    if (busy) return;
    clear();
    onClose();
  };
  return { body, setBody, busy, error, submit, cancel };
}

function ReplyActions({
  reply,
  onClose,
}: {
  reply: IReplyState;
  onClose: () => void;
}) {
  return (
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
  );
}

function ReplyFields({
  comment,
  reply,
  autoSend,
  onAutoSend,
  onClose,
}: {
  comment: IStudioComment;
  reply: IReplyState;
  autoSend: boolean;
  onAutoSend: (enabled: boolean) => void;
  onClose: () => void;
}) {
  return (
    <>
      <AgentSendTag autoSend={autoSend} body={reply.body} />
      <Textarea
        aria-label="Reply to comment"
        placeholder={`Reply to ${commentAuthorName(comment)}…`}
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
      <div className="shell-studio-comment-popover-footer">
        <AgentSendCheckbox autoSend={autoSend} onAutoSend={onAutoSend} />
        <ReplyActions reply={reply} onClose={onClose} />
      </div>
    </>
  );
}

type IReplyComposerProps = {
  comment: IStudioComment;
  onSubmit: (body: string, sendToAgent: boolean) => Promise<void>;
  onClose: () => void;
};

export function ReplyComposer({
  comment,
  onSubmit,
  onClose,
}: IReplyComposerProps) {
  const { autoSend, setAutoSend } = useAutoSendBreezy();
  const reply = useReplySubmit(comment, onSubmit, onClose, autoSend);
  return (
    <form
      className="shell-studio-comment-reply"
      onSubmit={event => {
        event.preventDefault();
        void reply.submit();
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") {
          event.preventDefault();
          reply.cancel();
        }
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          void reply.submit();
        }
      }}
    >
      <ReplyFields
        comment={comment}
        reply={reply}
        autoSend={autoSend}
        onAutoSend={setAutoSend}
        onClose={reply.cancel}
      />
    </form>
  );
}
