import * as React from "react";
import type { ISpeechConfig } from "@uikit/shell-api/contracts";
import { PromptInputButton } from "@/components/ai-elements/prompt-input";
import { LoaderCircleIcon, MicIcon, SquareIcon } from "lucide-react";
import type { IShellTransport } from "../../transport/types";
import {
  applySpeechTranscript,
  mergeSpeechTranscript,
  speechErrorMessage,
  speechLanguageOption,
  speechProviderReady,
  speechStreamLanguage,
  type SpeechLanguage,
} from "../../engine/speech";
import type {
  ISpeechSession,
  ISpeechSessionHandlers,
  SpeechSessionStatus,
} from "./speech-session";

export type ISpeechToTextButtonProps = {
  transport?: IShellTransport;
  config: ISpeechConfig | null;
  language: SpeechLanguage;
  value: string;
  onChange: (value: string) => void;
  getSelection: () => { start: number; end: number };
  onError?: (message: string) => void;
};

const captureAnchor = (
  value: string,
  getSelection: () => { start: number; end: number },
) => {
  const selection = getSelection();
  const start = Math.max(0, Math.min(selection.start, value.length));
  const end = Math.max(start, Math.min(selection.end, value.length));
  return { before: value.slice(0, start), after: value.slice(end) };
};

const useUnmountCleanup = (
  sessionRef: { current: ISpeechSession | null },
  mountedRef: { current: boolean },
) => {
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const session = sessionRef.current;
      sessionRef.current = null;
      void session?.stop();
    };
  }, [sessionRef, mountedRef]);
};

type IStartDictationArgs = {
  provider: ISpeechConfig["provider"];
  endpoint: string | null;
  transcribe?: IShellTransport["transcribeSpeech"];
  language: SpeechLanguage;
  anchorRef: { current: { before: string; after: string } };
  sessionRef: { current: ISpeechSession | null };
  mountedRef: { current: boolean };
  setStatus: (status: SpeechSessionStatus) => void;
  onChange: (value: string) => void;
  onError?: (message: string) => void;
};

const createSpeechSession = async (
  args: IStartDictationArgs,
  handlers: ISpeechSessionHandlers,
) => {
  const { transcribe } = args;
  if (args.provider === "cloudflare" && transcribe) {
    // Lazy: the cloud recorder stays out of the main bundle.
    const { startCloudSpeechSession } = await import("./speech-cloud-session");
    return startCloudSpeechSession(
      { language: args.language, transcribe },
      handlers,
    );
  }
  // Lazy: streaming capture stays out of the main bundle.
  const { startSpeechSession } = await import("./speech-session");
  if (!args.endpoint) throw new Error("Speech-to-text endpoint is missing.");
  return startSpeechSession(
    {
      endpoint: args.endpoint,
      language: speechStreamLanguage(
        args.language,
        globalThis.navigator?.language,
      ),
    },
    handlers,
  );
};

const startDictationSession = async (
  args: IStartDictationArgs,
): Promise<void> => {
  const { anchorRef, sessionRef, mountedRef } = args;
  args.setStatus("connecting");
  try {
    // Lazy: audio capture chunks load only on first dictation.
    if (!mountedRef.current) return;
    const session = await createSpeechSession(args, {
      onStatus: next => {
        if (!mountedRef.current) return;
        if (next === "idle") sessionRef.current = null;
        args.setStatus(next);
      },
      onTranscript: (committed, interim) => {
        if (!mountedRef.current) return;
        const transcript = mergeSpeechTranscript(committed, interim);
        args.onChange(applySpeechTranscript(anchorRef.current, transcript));
      },
      onError: message => {
        if (mountedRef.current) args.onError?.(message);
      },
    });
    if (!mountedRef.current) {
      void session.stop();
      return;
    }
    sessionRef.current = session;
  } catch (error) {
    if (!mountedRef.current) return;
    args.onError?.(speechErrorMessage(error));
    args.setStatus("idle");
  }
};

const stopDictation = async (
  sessionRef: { current: ISpeechSession | null },
  mountedRef: { current: boolean },
  setStatus: (status: SpeechSessionStatus) => void,
) => {
  const session = sessionRef.current;
  sessionRef.current = null;
  if (session) await session.stop();
  if (mountedRef.current) setStatus("idle");
};

type IBeginDictationArgs = {
  config: ISpeechConfig | null;
  transport?: IShellTransport;
  language: SpeechLanguage;
  value: string;
  onChange: (value: string) => void;
  getSelection: () => { start: number; end: number };
  onError?: (message: string) => void;
  anchorRef: { current: { before: string; after: string } };
  sessionRef: { current: ISpeechSession | null };
  mountedRef: { current: boolean };
  setStatus: (status: SpeechSessionStatus) => void;
};

const dictationSessionArgs = (
  args: IBeginDictationArgs,
): IStartDictationArgs => ({
  provider: args.config?.provider ?? null,
  endpoint: args.config?.wsUrl ?? null,
  transcribe: args.transport?.transcribeSpeech,
  language: args.language,
  anchorRef: args.anchorRef,
  sessionRef: args.sessionRef,
  mountedRef: args.mountedRef,
  setStatus: args.setStatus,
  onChange: args.onChange,
  onError: args.onError,
});

const beginDictation = (args: IBeginDictationArgs) => {
  if (
    !speechProviderReady(args.config, {
      transcribe: Boolean(args.transport?.transcribeSpeech),
    })
  ) {
    return;
  }
  args.onError?.("");
  args.anchorRef.current = captureAnchor(args.value, args.getSelection);
  void startDictationSession(dictationSessionArgs(args));
};

function useDictationSession({
  config,
  transport,
  language,
  value,
  onChange,
  getSelection,
  onError,
}: {
  config: ISpeechConfig | null;
  transport?: IShellTransport;
  language: SpeechLanguage;
  value: string;
  onChange: (value: string) => void;
  getSelection: () => { start: number; end: number };
  onError?: (message: string) => void;
}) {
  const [status, setStatus] = React.useState<SpeechSessionStatus>("idle");
  const sessionRef = React.useRef<ISpeechSession | null>(null);
  const anchorRef = React.useRef({ before: "", after: "" });
  const mountedRef = React.useRef(true);
  useUnmountCleanup(sessionRef, mountedRef);

  const start = () => {
    if (status !== "idle") return;
    beginDictation({
      config,
      transport,
      language,
      value,
      onChange,
      getSelection,
      onError,
      anchorRef,
      sessionRef,
      mountedRef,
      setStatus,
    });
  };

  const toggle = () => {
    if (status === "listening") {
      void stopDictation(sessionRef, mountedRef, setStatus);
    } else {
      start();
    }
  };

  return { status, toggle };
}

const dictationTarget = (language: SpeechLanguage) =>
  language === "auto" ? "auto-detect" : speechLanguageOption(language).label;

const dictationIcon = (status: SpeechSessionStatus) => {
  if (status === "connecting" || status === "stopping") {
    return (
      <LoaderCircleIcon className="animate-spin" size={15} aria-hidden="true" />
    );
  }
  if (status === "listening") {
    return <SquareIcon size={13} aria-hidden="true" />;
  }
  return <MicIcon size={15} aria-hidden="true" />;
};

const dictationTooltip = (status: SpeechSessionStatus, target: string) => {
  if (status === "connecting") return "Connecting…";
  if (status === "stopping") return "Finishing…";
  if (status === "listening") return `Stop dictation (${target})`;
  return `Dictate (${target})`;
};

const dictationStatusText = (status: SpeechSessionStatus, target: string) => {
  if (status === "listening") return `Listening (${target})`;
  if (status === "connecting") return "Connecting to speech-to-text";
  if (status === "stopping") return "Finishing transcription";
  return "";
};

function DictationControl({
  status,
  target,
  onToggle,
}: {
  status: SpeechSessionStatus;
  target: string;
  onToggle: () => void;
}) {
  const recording = status === "listening";
  const busy = status === "connecting" || status === "stopping";
  return (
    <>
      <PromptInputButton
        className="shell-composer-button shell-voice-button"
        data-recording={recording ? "true" : "false"}
        aria-label={recording ? "Stop dictation" : `Dictate (${target})`}
        aria-pressed={recording}
        tooltip={dictationTooltip(status, target)}
        disabled={busy}
        onClick={onToggle}
      >
        {dictationIcon(status)}
      </PromptInputButton>
      <span className="sr-only" role="status" aria-live="polite">
        {dictationStatusText(status, target)}
      </span>
    </>
  );
}

export function SpeechToTextButton({
  transport,
  config,
  language,
  value,
  onChange,
  getSelection,
  onError,
}: ISpeechToTextButtonProps) {
  const { status, toggle } = useDictationSession({
    config,
    transport,
    language,
    value,
    onChange,
    getSelection,
    onError,
  });
  if (
    !speechProviderReady(config, {
      transcribe: Boolean(transport?.transcribeSpeech),
    })
  ) {
    return null;
  }
  return (
    <DictationControl
      status={status}
      target={dictationTarget(language)}
      onToggle={toggle}
    />
  );
}
