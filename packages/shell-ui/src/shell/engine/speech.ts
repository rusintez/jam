import type {
  ISpeechConfig,
  ISpeechLanguage,
} from "@uikit/shell-api/contracts";

export type SpeechLanguage = ISpeechLanguage;
export type SpeechStreamLanguage = "en" | "ru";

export type ISpeechLanguageOption = {
  code: SpeechLanguage;
  label: string;
  nativeLabel: string;
  description: string;
  shortLabel: string;
};

export const SPEECH_LANGUAGES: readonly ISpeechLanguageOption[] = [
  {
    code: "auto",
    label: "Auto",
    nativeLabel: "Auto-detect",
    description: "Detect from speech",
    shortLabel: "AUTO",
  },
  {
    code: "en",
    label: "English",
    nativeLabel: "English",
    description: "English",
    shortLabel: "EN",
  },
  {
    code: "ru",
    label: "Russian",
    nativeLabel: "Русский",
    description: "Русский",
    shortLabel: "RU",
  },
];

export const DEFAULT_SPEECH_LANGUAGE: SpeechLanguage = "auto";
export const SPEECH_LANGUAGE_STORAGE_KEY = "shell-speech-language";
export const SPEECH_SAMPLE_RATE = 16000;
export const SPEECH_FRAME_SAMPLES = 1600;

type IReadableStorage = { getItem(key: string): string | null };
type IWritableStorage = { setItem(key: string, value: string): void };

export const parseSpeechLanguage = (value: unknown): SpeechLanguage =>
  value === "auto" || value === "en" || value === "ru"
    ? value
    : DEFAULT_SPEECH_LANGUAGE;

export const speechStreamLanguage = (
  language: SpeechLanguage,
  browserLanguage?: string | null,
): SpeechStreamLanguage => {
  if (language === "en" || language === "ru") return language;
  return browserLanguage?.toLowerCase().startsWith("ru") ? "ru" : "en";
};

export const speechProviderReady = (
  config: ISpeechConfig | null,
  options: { transcribe?: boolean } = {},
): boolean => {
  if (!config?.enabled) return false;
  if (config.provider === "cloudflare") return Boolean(options.transcribe);
  return Boolean(config.wsUrl);
};

export const speechLanguageOption = (
  code: SpeechLanguage,
): ISpeechLanguageOption =>
  SPEECH_LANGUAGES.find(option => option.code === code) ?? SPEECH_LANGUAGES[0]!;

export const readSpeechLanguage = (
  storage: IReadableStorage | null | undefined,
): SpeechLanguage => {
  try {
    return parseSpeechLanguage(storage?.getItem(SPEECH_LANGUAGE_STORAGE_KEY));
  } catch {
    return DEFAULT_SPEECH_LANGUAGE;
  }
};

export const writeSpeechLanguage = (
  storage: IWritableStorage | null | undefined,
  language: SpeechLanguage,
): void => {
  try {
    storage?.setItem(SPEECH_LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage may be unavailable (private mode/quota); language stays local.
  }
};

export const buildSpeechListenUrl = (
  endpoint: string,
  language: SpeechStreamLanguage,
): string => {
  const url = new URL(endpoint);
  if (url.protocol !== "ws:" && url.protocol !== "wss:") {
    throw new Error("Speech-to-text URL must use ws:// or wss://");
  }
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path.endsWith("/v1/listen") ? path : `${path}/v1/listen`;
  url.searchParams.set("language", language);
  url.searchParams.set("interim_results", "true");
  url.searchParams.set("vad", "true");
  url.searchParams.set("encoding", "pcm_s16le");
  url.searchParams.set("sample_rate", String(SPEECH_SAMPLE_RATE));
  return url.toString();
};

export type ISpeechServerMessage =
  | {
      type: "results";
      transcript: string;
      isFinal: boolean;
      speechFinal: boolean;
      fromFinalize: boolean;
    }
  | { type: "speech_started" }
  | { type: "error"; message: string }
  | { type: "close_stream" };

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;

const transcriptOf = (raw: Record<string, unknown>): string => {
  const channel = asRecord(raw.channel);
  const alternatives = channel?.alternatives;
  if (!Array.isArray(alternatives)) return "";
  const first = asRecord(alternatives[0]);
  return typeof first?.transcript === "string" ? first.transcript : "";
};

const resultsMessage = (
  raw: Record<string, unknown>,
): ISpeechServerMessage => ({
  type: "results",
  transcript: transcriptOf(raw),
  isFinal: raw.is_final === true,
  speechFinal: raw.speech_final === true,
  fromFinalize: raw.from_finalize === true,
});

const errorMessageOf = (raw: Record<string, unknown>): string =>
  typeof raw.message === "string" && raw.message.trim()
    ? raw.message
    : "Speech-to-text error";

const parseRecord = (raw: string): Record<string, unknown> | null => {
  try {
    return asRecord(JSON.parse(raw));
  } catch {
    return null;
  }
};

export const parseSpeechServerMessage = (
  raw: string,
): ISpeechServerMessage | null => {
  const record = parseRecord(raw);
  if (!record || typeof record.type !== "string") return null;
  switch (record.type) {
    case "Results":
      return resultsMessage(record);
    case "SpeechStarted":
      return { type: "speech_started" };
    case "Error":
      return { type: "error", message: errorMessageOf(record) };
    case "CloseStream":
      return { type: "close_stream" };
    default:
      return null;
  }
};

export const mergeSpeechTranscript = (
  committed: readonly string[],
  interim: string,
): string =>
  [...committed, interim]
    .map(part => part.trim())
    .filter(Boolean)
    .join(" ");

const needsSpaceBefore = (before: string, transcript: string): boolean =>
  before.length > 0 &&
  !/\s$/.test(before) &&
  transcript.length > 0 &&
  !/^[\s.,!?;:)]/u.test(transcript);

const needsSpaceAfter = (after: string, transcript: string): boolean =>
  after.length > 0 &&
  !/^\s/.test(after) &&
  !/^[.,!?;:)]/u.test(after) &&
  transcript.length > 0 &&
  !/\s$/.test(transcript);

export const applySpeechTranscript = (
  anchor: { before: string; after: string },
  transcript: string,
): string => {
  if (!transcript) return `${anchor.before}${anchor.after}`;
  const before = needsSpaceBefore(anchor.before, transcript)
    ? `${anchor.before} `
    : anchor.before;
  const after = needsSpaceAfter(anchor.after, transcript)
    ? ` ${anchor.after}`
    : anchor.after;
  return `${before}${transcript}${after}`;
};

export const encodePcm16 = (samples: Float32Array): Uint8Array => {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let index = 0; index < samples.length; index += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[index] ?? 0));
    const value =
      clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(index * 2, value, true);
  }
  return bytes;
};

export const resampleTo16k = (
  samples: Float32Array,
  inputRate: number,
): Float32Array => {
  if (inputRate === SPEECH_SAMPLE_RATE || samples.length === 0) return samples;
  if (!(inputRate > 0)) return samples;
  const ratio = inputRate / SPEECH_SAMPLE_RATE;
  const length = Math.floor(samples.length / ratio);
  const output = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    const position = index * ratio;
    const lower = Math.floor(position);
    const fraction = position - lower;
    const a = samples[lower] ?? 0;
    const b = samples[lower + 1] ?? a;
    output[index] = a + (b - a) * fraction;
  }
  return output;
};

export const createPcm16Framer = (
  onFrame: (bytes: Uint8Array) => void,
  frameSamples = SPEECH_FRAME_SAMPLES,
) => {
  const frame = new Float32Array(frameSamples);
  let filled = 0;
  const flush = () => {
    if (filled === 0) return;
    onFrame(encodePcm16(frame.subarray(0, filled)));
    filled = 0;
  };
  const push = (samples: Float32Array) => {
    let offset = 0;
    while (offset < samples.length) {
      const count = Math.min(frameSamples - filled, samples.length - offset);
      frame.set(samples.subarray(offset, offset + count), filled);
      filled += count;
      offset += count;
      if (filled === frameSamples) flush();
    }
  };
  return { push, flush };
};

export const speechErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Microphone permission was denied.";
    }
    if (error.name === "NotFoundError") {
      return "No microphone was found.";
    }
    return error.message || "Speech-to-text failed.";
  }
  return "Speech-to-text failed.";
};
