import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { LockIcon, PaperclipIcon, SendIcon } from "lucide-react";
import { shell } from "../../shell";
import {
  canWriteThreadUi,
  capabilitiesForWorkspace,
} from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { useFileUpload } from "./useFileUpload";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function ReadOnlyBanner() {
  return (
    <div className="shell-readonly-banner">
      <LockIcon size={16} aria-hidden="true" />
      <div>
        <strong>Read-only thread</strong>
        <span>
          This conversation is imported context. Messages, context, and agent
          runs are locked.
        </span>
      </div>
    </div>
  );
}

const useComposerAutoResize = (value: string) => {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (element.value !== value) element.value = value;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }, [value]);
  return ref;
};

function ComposerField({
  state,
  api,
  onSend,
}: {
  state: ShellState;
  api: ShellApi;
  onSend: () => void;
}) {
  const inputRef = useComposerAutoResize(state.composer);
  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    event.preventDefault();
    onSend();
  };
  return (
    <>
      <Textarea
        ref={inputRef}
        className="shell-composer-input"
        value={state.composer}
        onChange={event => api.setComposer(event.currentTarget.value)}
        onKeyDown={onKeyDown}
        placeholder={
          state.snapshot?.thread.kind === "cos"
            ? "Ask your Chief of Staff to delegate, organize, or brief you…"
            : "Message the thread…"
        }
        aria-label="Message"
        rows={1}
      />
      <Button
        variant="default"
        aria-label="Send message"
        disabled={!state.composer.trim()}
        onClick={onSend}
      >
        <SendIcon size={15} aria-hidden="true" />
      </Button>
    </>
  );
}

function ComposerError({ error }: { error: string }) {
  if (!error) return null;
  return (
    <p className="shell-form-error shell-composer-error" role="alert">
      {error}
    </p>
  );
}

function ComposerForm({
  state,
  api,
  transport,
  onSend,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  onSend: () => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const { busy, error, upload } = useFileUpload(
    transport,
    state.snapshot?.thread.id,
  );
  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await upload(file);
  };
  return (
    <div className="shell-composer-wrap">
      <div className="shell-composer">
        <input
          ref={inputRef}
          type="file"
          className="shell-composer-file-input"
          onChange={event => void onFile(event)}
          aria-label="Attach file"
        />
        {transport?.uploadFile ? (
          <Button
            aria-label="Attach file"
            title="Attach file"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            <PaperclipIcon size={15} aria-hidden="true" />
          </Button>
        ) : null}
        <ComposerField state={state} api={api} onSend={onSend} />
      </div>
      <span className="shell-composer-hint">
        {busy ? "Uploading…" : "Enter to send · Shift+Enter for newline"}
      </span>
      <ComposerError error={error} />
    </div>
  );
}

export function ThreadComposer({
  state,
  api,
  transport,
  onSend,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  onSend: () => void;
}) {
  const snapshot = state.snapshot;
  const me = state.me;
  if (!snapshot || !me) return null;
  const capabilities = capabilitiesForWorkspace(me, state.home);
  if (snapshot.thread.readOnly) return <ReadOnlyBanner />;
  if (!canWriteThreadUi(snapshot.thread, capabilities)) return null;
  return (
    <ComposerForm
      state={state}
      api={api}
      transport={transport}
      onSend={onSend}
    />
  );
}
