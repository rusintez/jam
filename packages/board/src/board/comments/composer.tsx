import * as React from "react";
import { CommentAvatar } from "./avatar";
import { displayName, timeLabel } from "./format";
import { CommentsPaneError } from "./shared";
import type { CommentMessage } from "./types";

export function MessageList({ messages }: { messages: CommentMessage[] }) {
  return (
    <div className="board-comment-messages">
      {messages.map(message => (
        <article className="board-comment-message" key={message.id}>
          <CommentAvatar author={message.author} />
          <div>
            <header>
              <strong>{displayName(message.author)}</strong>
              <time>{timeLabel(message.createdAt)}</time>
            </header>
            <p>{message.body}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

type ComposerFormProps = {
  body: string;
  setBody: (value: string) => void;
  busy: boolean;
  error: string;
  placeholder: string;
  submitLabel: string;
  onCancel?: () => void;
  onSubmit: () => void;
};

function CommentComposerForm({
  body,
  setBody,
  busy,
  error,
  placeholder,
  submitLabel,
  onCancel,
  onSubmit,
}: ComposerFormProps) {
  return (
    <form
      className="board-comment-composer"
      onSubmit={event => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <textarea
        value={body}
        onChange={event => setBody(event.target.value)}
        placeholder={placeholder}
        rows={2}
        autoFocus
        onKeyDown={event => {
          if (event.key === "Escape" && onCancel) {
            event.preventDefault();
            onCancel();
          }
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            onSubmit();
          }
        }}
      />
      <div>
        <span>⌘Enter to send · @email to mention</span>
        <button type="submit" disabled={!body.trim() || busy}>
          {busy ? "Sending…" : submitLabel}
        </button>
      </div>
      {error ? <CommentsPaneError message={error} /> : null}
    </form>
  );
}

export function CommentComposer({
  onSubmit,
  placeholder,
  submitLabel,
  onCancel,
}: {
  onSubmit: (body: string) => Promise<void>;
  placeholder: string;
  submitLabel: string;
  onCancel?: () => void;
}) {
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const submittingRef = React.useRef(false);

  const submit = async () => {
    if (!body.trim() || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await onSubmit(body.trim());
      setBody("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <CommentComposerForm
      body={body}
      setBody={setBody}
      busy={busy}
      error={error}
      placeholder={placeholder}
      submitLabel={submitLabel}
      onCancel={onCancel}
      onSubmit={() => void submit()}
    />
  );
}
