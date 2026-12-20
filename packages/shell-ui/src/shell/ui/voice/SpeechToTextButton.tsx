import * as React from "react";
import type { ISpeechConfig } from "@uikit/shell-api/contracts";
import { PromptInputButton } from "@/components/ai-elements/prompt-input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CheckIcon,
  ChevronDownIcon,
  LoaderCircleIcon,
  MicIcon,
  SquareIcon,
} from "lucide-react";
import type { IShellTransport } from "../../transport/types";
import {
  applySpeechTranscript,
  DEFAULT_SPEECH_LANGUAGE,
  mergeSpeechTranscript,
  parseSpeechLanguage,
  readSpeechLanguage,
  SPEECH_LANGUAGES,
  speechErrorMessage,
  speechLanguageOption,
  writeSpeechLanguage,
  type ISpeechLanguageOption,
  type SpeechLanguage,
} from "../../engine/speech";
import type {
  ISpeechSession,
  ISpeechSessionHandlers,
  SpeechSessionStatus,
} from "./speech-session";

export type ISpeechToTextButtonProps = {
  transport?: IShellTransport;
  value: string;
  onChange: (value: string) => void;
  getSelection: () => { start: number; end: number };
  onError?: (message: string) => void;
};

const readStoredLanguage = (): SpeechLanguage => {
  try {
    return readSpeechLanguage(globalThis.localStorage);
  } catch {
    return DEFAULT_SPEECH_LANGUAGE;
  }
};

const persistLanguage = (language: SpeechLanguage) => {
  try {
    writeSpeechLanguage(globalThis.localStorage, language);
  } catch {
    // Storage can be unavailable; the chosen language still applies locally.
  }
};

const useSpeechConfig = (transport?: IShellTransport) => {
  const [config, setConfig] = React.useState<ISpeechConfig | null>(null);
  const load = transport?.getSpeechConfig;
  React.useEffect(() => {
    if (!load) return;
    let cancelled = false;
    void load
      .call(transport)
      .then(next => {
        if (!cancelled) setConfig(next);
      })
      .catch(() => {
        if (!cancelled) {
          setConfig({ enabled: false, provider: null, wsUrl: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [load, transport]);
  if (!load) {
    return {
      enabled: false,
      provider: null,
      wsUrl: null,
    } satisfies ISpeechConfig;
  }
  return config;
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
    { endpoint: args.endpoint, language: args.language },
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

const speechProviderReady = (
  config: ISpeechConfig | null,
  transport?: IShellTransport,
) => {
  if (!config?.enabled) return false;
  if (config.provider === "cloudflare") {
    return Boolean(transport?.transcribeSpeech);
  }
  return Boolean(config.wsUrl);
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

const beginDictation = (args: IBeginDictationArgs) => {
  if (!speechProviderReady(args.config, args.transport)) return;
  args.onError?.("");
  args.anchorRef.current = captureAnchor(args.value, args.getSelection);
  void startDictationSession({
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

function LanguageMenu({
  language,
  disabled,
  onChoose,
}: {
  language: SpeechLanguage;
  disabled: boolean;
  onChoose: (language: SpeechLanguage) => void;
}) {
  const option = speechLanguageOption(language);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="shell-composer-button shell-voice-language"
        aria-label={`Dictation language: ${option.label}`}
        title={`Dictation language: ${option.label}`}
        disabled={disabled}
      >
        <span>{option.shortLabel}</span>
        <ChevronDownIcon size={10} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Dictation language</DropdownMenuLabel>
          {SPEECH_LANGUAGES.map(item => (
            <DropdownMenuItem
              key={item.code}
              onClick={() => onChoose(item.code)}
            >
              <span>{item.label}</span>
              <span className="shell-voice-language-native">
                {item.nativeLabel}
              </span>
              {item.code === language ? (
                <CheckIcon size={13} aria-hidden="true" />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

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

const dictationTooltip = (status: SpeechSessionStatus, label: string) => {
  if (status === "connecting") return "Connecting…";
  if (status === "stopping") return "Finishing…";
  if (status === "listening") return `Stop dictation (${label})`;
  return `Dictate in ${label}`;
};

const dictationStatusText = (status: SpeechSessionStatus, label: string) => {
  if (status === "listening") return `Listening in ${label}`;
  if (status === "connecting") return "Connecting to speech-to-text";
  if (status === "stopping") return "Finishing transcription";
  return "";
};

function DictationControl({
  status,
  option,
  onToggle,
}: {
  status: SpeechSessionStatus;
  option: ISpeechLanguageOption;
  onToggle: () => void;
}) {
  const recording = status === "listening";
  const busy = status === "connecting" || status === "stopping";
  return (
    <>
      <PromptInputButton
        className="shell-composer-button shell-voice-button"
        data-recording={recording ? "true" : "false"}
        aria-label={recording ? "Stop dictation" : `Dictate in ${option.label}`}
        aria-pressed={recording}
        tooltip={dictationTooltip(status, option.label)}
        disabled={busy}
        onClick={onToggle}
      >
        {dictationIcon(status)}
      </PromptInputButton>
      <span className="sr-only" role="status" aria-live="polite">
        {dictationStatusText(status, option.label)}
      </span>
    </>
  );
}

export function SpeechToTextButton({
  transport,
  value,
  onChange,
  getSelection,
  onError,
}: ISpeechToTextButtonProps) {
  const config = useSpeechConfig(transport);
  const [language, setLanguage] = React.useState(readStoredLanguage);
  const { status, toggle } = useDictationSession({
    config,
    transport,
    language,
    value,
    onChange,
    getSelection,
    onError,
  });
  if (!speechProviderReady(config, transport)) return null;

  const option = speechLanguageOption(language);
  const chooseLanguage = (next: SpeechLanguage) => {
    if (status !== "idle") return;
    setLanguage(parseSpeechLanguage(next));
    persistLanguage(next);
  };
  return (
    <>
      <LanguageMenu
        language={language}
        disabled={status !== "idle"}
        onChoose={chooseLanguage}
      />
      <DictationControl status={status} option={option} onToggle={toggle} />
    </>
  );
}
