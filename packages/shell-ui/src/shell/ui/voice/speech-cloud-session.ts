import type {
  ISpeechLanguage,
  ISpeechTranscription,
} from "@uikit/shell-api/contracts";
import { speechErrorMessage } from "../../engine/speech";
import type { ISpeechSession, ISpeechSessionHandlers } from "./speech-session";

const RECORDER_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
];
const MAX_RECORDING_MS = 120_000;

export type ICloudSpeechSessionOptions = {
  language: ISpeechLanguage;
  transcribe: (
    audio: Blob,
    language: ISpeechLanguage,
  ) => Promise<ISpeechTranscription>;
};

const recorderMimeType = () => {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function"
  ) {
    return undefined;
  }
  return RECORDER_MIME_TYPES.find(type => MediaRecorder.isTypeSupported(type));
};

class CloudSpeechSession implements ISpeechSession {
  private readonly handlers: ISpeechSessionHandlers;
  private readonly options: ICloudSpeechSessionOptions;
  private stream: MediaStream | undefined;
  private recorder: MediaRecorder | undefined;
  private chunks: Blob[] = [];
  private limitTimer: ReturnType<typeof setTimeout> | undefined;
  private stopPromise: Promise<void> | undefined;

  constructor(
    options: ICloudSpeechSessionOptions,
    handlers: ISpeechSessionHandlers,
  ) {
    this.options = options;
    this.handlers = handlers;
  }

  async start(): Promise<void> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new Error("Microphone capture is not supported in this browser.");
    }
    if (typeof MediaRecorder === "undefined") {
      throw new Error("Voice recording is not supported in this browser.");
    }
    this.handlers.onStatus("connecting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      this.stream = stream;
      const mimeType = recorderMimeType();
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
      this.recorder = recorder;
      recorder.addEventListener("dataavailable", event => {
        if (event.data.size > 0) this.chunks.push(event.data);
      });
      recorder.addEventListener("error", () => {
        this.handlers.onError("Voice recording failed.");
        void this.stop();
      });
      recorder.start();
      this.handlers.onStatus("listening");
      this.limitTimer = setTimeout(() => {
        void this.stop();
      }, MAX_RECORDING_MS);
    } catch (error) {
      await this.cleanup();
      this.handlers.onStatus("idle");
      throw error;
    }
  }

  stop(): Promise<void> {
    this.stopPromise ??= this.stopSession();
    return this.stopPromise;
  }

  private async stopSession(): Promise<void> {
    clearTimeout(this.limitTimer);
    this.limitTimer = undefined;
    const recorder = this.recorder;
    if (!recorder) {
      await this.cleanup();
      this.handlers.onStatus("idle");
      return;
    }
    this.handlers.onStatus("stopping");
    if (recorder.state !== "inactive") {
      const stopped = new Promise<void>(resolve => {
        recorder.addEventListener("stop", () => resolve(), { once: true });
      });
      recorder.stop();
      await stopped;
    }
    const blob = new Blob(this.chunks, {
      type: recorder.mimeType || "audio/webm",
    });
    await this.cleanup();
    try {
      if (blob.size === 0) throw new Error("No audio was recorded.");
      const result = await this.options.transcribe(blob, this.options.language);
      const text = result.text.trim();
      if (text) this.handlers.onTranscript([text], "");
    } catch (error) {
      this.handlers.onError(speechErrorMessage(error));
    }
    this.handlers.onStatus("idle");
  }

  private async cleanup(): Promise<void> {
    const stream = this.stream;
    this.stream = undefined;
    this.recorder = undefined;
    stream?.getTracks().forEach(track => track.stop());
  }
}

export const startCloudSpeechSession = async (
  options: ICloudSpeechSessionOptions,
  handlers: ISpeechSessionHandlers,
): Promise<ISpeechSession> => {
  const session = new CloudSpeechSession(options, handlers);
  await session.start();
  return session;
};
