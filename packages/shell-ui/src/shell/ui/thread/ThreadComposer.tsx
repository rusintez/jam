import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import {
  PromptInput,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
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

function ComposerField({ state, api }: { state: ShellState; api: ShellApi }) {
  const inputRef = useComposerAutoResize(state.composer);
  return (
    <PromptInputTextarea
      ref={inputRef}
      className="shell-composer-input"
      value={state.composer}
      onChange={event => api.setComposer(event.currentTarget.value)}
      placeholder={
        state.snapshot?.thread.kind === "cos"
          ? "Ask your Chief of Staff to delegate, organize, or brief you…"
          : "Message the thread…"
      }
      aria-label="Message"
      rows={1}
    />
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

const useComposerFile = (
  transport: IShellTransport | undefined,
  threadId: string | undefined,
) => {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const { busy, error, upload } = useFileUpload(transport, threadId);
  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await upload(file);
  };
  return { busy, error, inputRef, onFile };
};

function ComposerTools({
  inputRef,
  busy,
  visible,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  busy: boolean;
  visible: boolean;
}) {
  return (
    <PromptInputHeader className="ai-prompt-header">
      {visible ? (
        <PromptInputTools className="ai-prompt-tools">
          <PromptInputButton
            className="shell-composer-button"
            aria-label="Attach file"
            tooltip="Attach file"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            <PaperclipIcon size={15} aria-hidden="true" />
          </PromptInputButton>
        </PromptInputTools>
      ) : null}
    </PromptInputHeader>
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
  const file = useComposerFile(transport, state.snapshot?.thread.id);
  return (
    <div className="shell-composer-wrap">
      <PromptInput className="shell-composer" onSubmit={() => onSend()}>
        <input
          ref={file.inputRef}
          type="file"
          className="shell-composer-file-input"
          onChange={event => void file.onFile(event)}
          aria-label="Attach file"
        />
        <ComposerTools
          inputRef={file.inputRef}
          busy={file.busy}
          visible={Boolean(transport?.uploadFile)}
        />
        <PromptInputBody>
          <ComposerField state={state} api={api} />
        </PromptInputBody>
        <PromptInputFooter className="ai-prompt-footer">
          <PromptInputSubmit
            className="shell-composer-button"
            disabled={!state.composer.trim()}
            aria-label="Send message"
          >
            <SendIcon size={15} aria-hidden="true" />
          </PromptInputSubmit>
        </PromptInputFooter>
      </PromptInput>
      <span className="shell-composer-hint">
        {file.busy ? "Uploading…" : "Enter to send · Shift+Enter for newline"}
      </span>
      <ComposerError error={file.error} />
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
