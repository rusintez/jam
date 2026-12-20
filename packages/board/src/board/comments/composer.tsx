import * as React from "react";
import type { IBoardCommentPostOptions } from "../app-types";
import { CommentAvatar } from "./avatar";
import { displayName, timeLabel } from "./format";
import { CommentsPaneError } from "./shared";
import type { CommentMessage } from "./types";

const AUTO_SEND_AGENT_KEY = "shell-studio-auto-send-breezy";
const AGENT_MENTION_RE = /@(?:breezy|astra|claude)\b/i;

const useAutoSendAgent = (enabled: boolean) => {
  const [autoSend, setAutoSend] = React.useState(() => {
    if (!enabled) return false;
    try {
      return globalThis.localStorage?.getItem(AUTO_SEND_AGENT_KEY) === "1";
    } catch {
      return false;
    }
  });
  const update = (next: boolean) => {
    setAutoSend(next);
    try {
      globalThis.localStorage?.setItem(AUTO_SEND_AGENT_KEY, next ? "1" : "0");
    } catch {
      // Local storage unavailable.
    }
  };
  return { autoSend, setAutoSend: update };
};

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
  canSendToAgent: boolean;
  autoSend: boolean;
  onAutoSend: (enabled: boolean) => void;
};

function AgentSendToggle({
  autoSend,
  onAutoSend,
}: {
  autoSend: boolean;
  onAutoSend: (enabled: boolean) => void;
}) {
  return (
    <label
      className="board-comment-agent-toggle"
      title="Automatically tag @Breezy and ask the agent to work on this comment"
    >
      <input
        type="checkbox"
        checked={autoSend}
        onChange={event => onAutoSend(event.currentTarget.checked)}
      />
      <span>Send to Breezy</span>
    </label>
  );
}

function ComposerFooter({
  body,
  busy,
  submitLabel,
  canSendToAgent,
  autoSend,
  onAutoSend,
}: Pick<
  ComposerFormProps,
  "body" | "busy" | "submitLabel" | "canSendToAgent" | "autoSend" | "onAutoSend"
>) {
  return (
    <div>
      <span>
        ⌘Enter to send · @email to mention
        {canSendToAgent && autoSend && !AGENT_MENTION_RE.test(body) ? (
          <span className="board-comment-agent-chip">@Breezy</span>
        ) : null}
      </span>
      <div className="board-comment-submit">
        {canSendToAgent ? (
          <AgentSendToggle autoSend={autoSend} onAutoSend={onAutoSend} />
        ) : null}
        <button type="submit" disabled={!body.trim() || busy}>
          {busy ? "Sending…" : submitLabel}
        </button>
      </div>
    </div>
  );
}

function CommentComposerForm({
  body,
  setBody,
  busy,
  error,
  placeholder,
  submitLabel,
  onCancel,
  onSubmit,
  canSendToAgent,
  autoSend,
  onAutoSend,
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
      <ComposerFooter
        body={body}
        busy={busy}
        submitLabel={submitLabel}
        canSendToAgent={canSendToAgent}
        autoSend={autoSend}
        onAutoSend={onAutoSend}
      />
      {error ? <CommentsPaneError message={error} /> : null}
    </form>
  );
}

const useComposerState = (
  onSubmit: (body: string, options?: IBoardCommentPostOptions) => Promise<void>,
  canSendToAgent: boolean,
) => {
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const submittingRef = React.useRef(false);
  const { autoSend, setAutoSend } = useAutoSendAgent(canSendToAgent);
  const submit = async () => {
    if (!body.trim() || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await onSubmit(
        body.trim(),
        canSendToAgent && autoSend ? { sendToAgent: true } : undefined,
      );
      setBody("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };
  return { body, setBody, busy, error, autoSend, setAutoSend, submit };
};

export function CommentComposer({
  onSubmit,
  placeholder,
  submitLabel,
  onCancel,
  canSendToAgent = false,
}: {
  onSubmit: (body: string, options?: IBoardCommentPostOptions) => Promise<void>;
  placeholder: string;
  submitLabel: string;
  onCancel?: () => void;
  canSendToAgent?: boolean;
}) {
  const state = useComposerState(onSubmit, canSendToAgent);
  return (
    <CommentComposerForm
      body={state.body}
      setBody={state.setBody}
      busy={state.busy}
      error={state.error}
      placeholder={placeholder}
      submitLabel={submitLabel}
      onCancel={onCancel}
      onSubmit={() => void state.submit()}
      canSendToAgent={canSendToAgent}
      autoSend={state.autoSend}
      onAutoSend={state.setAutoSend}
    />
  );
}
