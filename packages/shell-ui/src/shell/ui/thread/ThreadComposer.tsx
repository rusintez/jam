import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { ISpeechConfig } from "@uikit/shell-api/contracts";
import {
  PromptInput,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSubmit,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { LockIcon, PaperclipIcon, SendIcon } from "lucide-react";
import { shell } from "../../shell";
import {
  canWriteThreadUi,
  capabilitiesForThread,
} from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import type { SpeechLanguage } from "../../engine/speech";
import { ComposerSettingsMenu } from "./ComposerSettingsMenu";
import { useComposerSpeechSettings } from "./useComposerSpeech";
import { useFileUpload } from "./useFileUpload";
import { startPromptForThread } from "../../engine/setup";
import { Button } from "@/components/ui/button";
import {
  MentionComposerInput,
  composerSelectionOffsets,
} from "../mentions/MentionComposerInput";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

// The speech-to-text controls and audio session stay out of the main bundle.
const SpeechToTextButton = React.lazy(() =>
  import("../voice/SpeechToTextButton").then(module => ({
    default: module.SpeechToTextButton,
  })),
);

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

function composerPlaceholder(state: ShellState) {
  if (state.snapshot?.thread.planMode)
    return "Describe what Breezy should plan…";
  if (state.snapshot?.thread.kind === "cos") {
    return "Ask your Chief of Staff to delegate, organize, or brief you…";
  }
  return "Message the thread…";
}

function ComposerField({
  state,
  api,
  inputRef,
  onSend,
}: {
  state: ShellState;
  api: ShellApi;
  inputRef: React.RefObject<HTMLDivElement | null>;
  onSend: () => void;
}) {
  return (
    <MentionComposerInput
      inputRef={inputRef}
      value={state.composer}
      onChange={api.setComposer}
      onSubmit={onSend}
      placeholder={composerPlaceholder(state)}
      ariaLabel="Message"
      accountId={state.activeAccountId}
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

function ComposerErrors({
  fileError,
  speechError,
}: {
  fileError: string;
  speechError: string;
}) {
  return (
    <>
      <ComposerError error={fileError} />
      <ComposerError error={speechError} />
    </>
  );
}

const useComposerSpeech = (
  state: ShellState,
  inputRef: React.RefObject<HTMLDivElement | null>,
) => {
  const [speechError, setSpeechError] = React.useState("");
  const getSelection = () => {
    const input = inputRef.current;
    const length = state.composer.length;
    if (!input) return { start: length, end: length };
    const offsets = composerSelectionOffsets(input);
    return {
      start: Math.min(offsets.start, length),
      end: Math.min(offsets.end, length),
    };
  };
  return { speechError, setSpeechError, getSelection };
};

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

function ComposerFileInput({
  inputRef,
  onFile,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  onFile: (event: React.ChangeEvent<HTMLInputElement>) => void | Promise<void>;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      className="shell-composer-file-input"
      onChange={event => void onFile(event)}
      aria-label="Attach file"
    />
  );
}

function ComposerAttachButton({
  inputRef,
  busy,
  visible,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  busy: boolean;
  visible: boolean;
}) {
  if (!visible) return null;
  return (
    <PromptInputButton
      className="shell-composer-button"
      aria-label="Attach file"
      tooltip="Attach file"
      disabled={busy}
      onClick={() => inputRef.current?.click()}
    >
      <PaperclipIcon size={15} aria-hidden="true" />
    </PromptInputButton>
  );
}

function ComposerTools({
  inputRef,
  busy,
  visible,
  transport,
  state,
  api,
  getSelection,
  onSpeechError,
  speechConfig,
  speechLanguage,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  busy: boolean;
  visible: boolean;
  transport?: IShellTransport;
  state: ShellState;
  api: ShellApi;
  getSelection: () => { start: number; end: number };
  onSpeechError: (message: string) => void;
  speechConfig: ISpeechConfig | null;
  speechLanguage: SpeechLanguage;
}) {
  return (
    <PromptInputHeader className="ai-prompt-header">
      <PromptInputTools className="ai-prompt-tools">
        <ComposerAttachButton
          inputRef={inputRef}
          busy={busy}
          visible={visible}
        />
        {transport ? (
          <React.Suspense fallback={null}>
            <SpeechToTextButton
              key={state.snapshot?.thread.id}
              transport={transport}
              config={speechConfig}
              language={speechLanguage}
              value={state.composer}
              onChange={api.setComposer}
              getSelection={getSelection}
              onError={onSpeechError}
            />
          </React.Suspense>
        ) : null}
      </PromptInputTools>
    </PromptInputHeader>
  );
}

function ComposerFooter({
  state,
  api,
  transport,
  speechReady,
  speechLanguage,
  onSpeechLanguageChange,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  speechReady: boolean;
  speechLanguage: SpeechLanguage;
  onSpeechLanguageChange: (language: SpeechLanguage) => void;
}) {
  return (
    <PromptInputFooter className="ai-prompt-footer">
      <PromptInputTools className="shell-composer-models">
        <ComposerSettingsMenu
          state={state}
          api={api}
          transport={transport}
          speechReady={speechReady}
          speechLanguage={speechLanguage}
          onSpeechLanguageChange={onSpeechLanguageChange}
        />
      </PromptInputTools>
      <PromptInputSubmit
        className="shell-composer-button"
        disabled={!state.composer.trim()}
        aria-label="Send message"
      >
        <SendIcon size={15} aria-hidden="true" />
      </PromptInputSubmit>
    </PromptInputFooter>
  );
}

const useComposerFocusRequest = (
  state: ShellState,
  api: ShellApi,
  inputRef: React.RefObject<HTMLDivElement | null>,
) => {
  React.useEffect(() => {
    if (
      !state.snapshot ||
      state.focusComposerThreadId !== state.snapshot.thread.id
    ) {
      return;
    }
    inputRef.current?.focus();
    api.clearComposerFocus();
  }, [api, inputRef, state.focusComposerThreadId, state.snapshot]);
};

function ComposerStartHelper({
  state,
  api,
}: {
  state: ShellState;
  api: ShellApi;
}) {
  const insert = () => {
    if (state.composer.trim() || !state.snapshot) return;
    api.setComposer(startPromptForThread(state.snapshot.thread.title));
    api.requestComposerFocus(state.snapshot.thread.id);
  };
  return (
    <div className="shell-composer-helper">
      <Button type="button" variant="ghost" size="sm" onClick={insert}>
        Help me start
      </Button>
    </div>
  );
}

type IComposerFormProps = {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  onSend: () => void;
  showStartHelper: boolean;
};

function ComposerForm({
  state,
  api,
  transport,
  onSend,
  showStartHelper,
}: IComposerFormProps) {
  const file = useComposerFile(transport, state.snapshot?.thread.id);
  const inputRef = React.useRef<HTMLDivElement>(null);
  const speech = useComposerSpeech(state, inputRef);
  const speechSettings = useComposerSpeechSettings(transport);
  useComposerFocusRequest(state, api, inputRef);
  return (
    <div className="shell-composer-wrap">
      {showStartHelper ? <ComposerStartHelper state={state} api={api} /> : null}
      <PromptInput className="shell-composer" onSubmit={() => onSend()}>
        <ComposerFileInput inputRef={file.inputRef} onFile={file.onFile} />
        <ComposerTools
          inputRef={file.inputRef}
          busy={file.busy}
          visible={Boolean(transport?.uploadFile)}
          transport={transport}
          state={state}
          api={api}
          getSelection={speech.getSelection}
          onSpeechError={speech.setSpeechError}
          speechConfig={speechSettings.config}
          speechLanguage={speechSettings.language}
        />
        <PromptInputBody>
          <ComposerField
            state={state}
            api={api}
            inputRef={inputRef}
            onSend={onSend}
          />
        </PromptInputBody>
        <ComposerFooter
          state={state}
          api={api}
          transport={transport}
          speechReady={speechSettings.ready}
          speechLanguage={speechSettings.language}
          onSpeechLanguageChange={speechSettings.setLanguage}
        />
      </PromptInput>
      <ComposerErrors fileError={file.error} speechError={speech.speechError} />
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
  const capabilities = capabilitiesForThread(me, state.home, snapshot.thread);
  if (snapshot.thread.readOnly) return <ReadOnlyBanner />;
  if (!canWriteThreadUi(snapshot.thread, capabilities)) return null;
  return (
    <ComposerForm
      state={state}
      api={api}
      transport={transport}
      onSend={onSend}
      showStartHelper={
        snapshot.thread.kind === "thread" &&
        snapshot.messages.length === 0 &&
        !state.composer.trim()
      }
    />
  );
}
