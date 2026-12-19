import * as React from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { IArtifactComment } from "@uikit/shell-api/contracts";
import { commentAuthorName } from "../../engine/studio-comments";
import type { IShellTransport } from "../../transport/types";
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
  artifactId: string,
  versionId: string | null,
  comment: IArtifactComment,
  transport: IShellTransport,
  onClose: () => void,
  onChanged: () => void,
  autoSend: boolean,
): IReplyState {
  const { body, edit: setBody, clear } = useCommentText("reply:" + comment.id);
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
        sendToAgent: autoSend,
      });
      clear();
      onClose();
      onChanged();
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
  comment: IArtifactComment;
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
  artifactId: string;
  versionId: string | null;
  comment: IArtifactComment;
  transport: IShellTransport;
  onClose: () => void;
  onChanged: () => void;
};

export function ReplyComposer({
  artifactId,
  versionId,
  comment,
  transport,
  onClose,
  onChanged,
}: IReplyComposerProps) {
  const { autoSend, setAutoSend } = useAutoSendBreezy();
  const reply = useReplySubmit(
    artifactId,
    versionId,
    comment,
    transport,
    onClose,
    onChanged,
    autoSend,
  );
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
