import {
  buildSpeechListenUrl,
  parseSpeechServerMessage,
  type ISpeechServerMessage,
  type SpeechStreamLanguage,
} from "../../engine/speech";
import {
  startMicrophoneCapture,
  type IMicrophoneCapture,
} from "./speech-capture";

export type SpeechSessionStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "stopping";

export type ISpeechSessionHandlers = {
  onStatus: (status: SpeechSessionStatus) => void;
  onTranscript: (committed: readonly string[], interim: string) => void;
  onError: (message: string) => void;
};

export type ISpeechSession = {
  stop(): Promise<void>;
};

type ISpeechResultMessage = Extract<ISpeechServerMessage, { type: "results" }>;

type ISessionOptions = {
  endpoint: string;
  language: SpeechStreamLanguage;
};

const CONNECT_TIMEOUT_MS = 10_000;
const CLOSE_TIMEOUT_MS = 10_000;

const waitForOpen = (socket: WebSocket): Promise<void> =>
  new Promise((resolve, reject) => {
    if (socket.readyState === WebSocket.OPEN) {
      resolve();
      return;
    }
    const finish = (error?: Error) => {
      clearTimeout(timer);
      socket.removeEventListener("open", onOpen);
      socket.removeEventListener("error", onError);
      if (error) reject(error);
      else resolve();
    };
    const onOpen = () => finish();
    const onError = () =>
      finish(new Error("Could not connect to the speech-to-text server."));
    const timer = setTimeout(
      () => finish(new Error("Speech-to-text server did not respond.")),
      CONNECT_TIMEOUT_MS,
    );
    socket.addEventListener("open", onOpen);
    socket.addEventListener("error", onError);
  });

class OxWhisperSession implements ISpeechSession {
  private readonly socket: WebSocket;
  private readonly handlers: ISpeechSessionHandlers;
  private capture: IMicrophoneCapture | undefined;
  private committed: string[] = [];
  private interim = "";
  private closed = false;
  private closing = false;
  private started = false;
  private reportedError = false;
  private closeTimer: ReturnType<typeof setTimeout> | undefined;
  private resolveClosed: (() => void) | undefined;
  private stopPromise: Promise<void> | undefined;

  constructor(options: ISessionOptions, handlers: ISpeechSessionHandlers) {
    this.handlers = handlers;
    this.socket = new WebSocket(
      buildSpeechListenUrl(options.endpoint, options.language),
    );
    this.socket.binaryType = "arraybuffer";
    this.socket.addEventListener("message", event => this.handleMessage(event));
    this.socket.addEventListener("close", event => this.handleClose(event));
  }

  async start(): Promise<void> {
    this.handlers.onStatus("connecting");
    try {
      await waitForOpen(this.socket);
      this.capture = await startMicrophoneCapture(bytes => {
        if (this.socket.readyState === WebSocket.OPEN) this.socket.send(bytes);
      });
      if (this.socket.readyState !== WebSocket.OPEN) {
        throw new Error("Speech-to-text connection closed.");
      }
    } catch (error) {
      this.closing = true;
      this.closed = true;
      await this.cleanupCapture();
      this.socket.close();
      this.handlers.onStatus("idle");
      throw error;
    }
    this.started = true;
    this.handlers.onStatus("listening");
  }

  stop(): Promise<void> {
    this.stopPromise ??= this.stopSession();
    return this.stopPromise;
  }

  private async stopSession(): Promise<void> {
    this.closing = true;
    this.handlers.onStatus("stopping");
    await this.cleanupCapture();
    if (this.socket.readyState === WebSocket.OPEN && !this.closed) {
      const closedPromise = new Promise<void>(resolve => {
        this.resolveClosed = resolve;
        this.closeTimer = setTimeout(resolve, CLOSE_TIMEOUT_MS);
      });
      this.socket.send(JSON.stringify({ type: "CloseStream" }));
      await closedPromise;
    }
    this.closed = true;
    this.socket.close();
    this.handlers.onStatus("idle");
  }

  private async cleanupCapture(): Promise<void> {
    const current = this.capture;
    this.capture = undefined;
    if (current) await current.stop();
  }

  private handleMessage(event: MessageEvent): void {
    if (typeof event.data !== "string") return;
    const message = parseSpeechServerMessage(event.data);
    if (!message) return;
    if (message.type === "results") {
      this.handleResult(message);
      return;
    }
    if (message.type === "error") {
      this.reportedError = true;
      this.handlers.onError(message.message);
      if (this.closing) this.finish();
      return;
    }
    if (message.type === "close_stream") this.finish();
  }

  private handleResult(message: ISpeechResultMessage): void {
    if (message.isFinal) {
      if (message.transcript.trim()) {
        this.committed = [...this.committed, message.transcript];
      }
      this.interim = "";
    } else {
      this.interim = message.transcript;
    }
    this.handlers.onTranscript(this.committed, this.interim);
  }

  private handleClose(event: CloseEvent): void {
    if (this.closing || this.closed) return;
    this.closed = true;
    this.finish();
    if (!this.started) return;
    void this.cleanupCapture();
    this.handlers.onStatus("idle");
    if (!this.reportedError) {
      this.handlers.onError(
        event.reason || "Speech-to-text connection closed.",
      );
    }
  }

  private finish(): void {
    clearTimeout(this.closeTimer);
    this.closeTimer = undefined;
    const resolve = this.resolveClosed;
    this.resolveClosed = undefined;
    resolve?.();
  }
}

export const startSpeechSession = async (
  options: ISessionOptions,
  handlers: ISpeechSessionHandlers,
): Promise<ISpeechSession> => {
  const session = new OxWhisperSession(options, handlers);
  await session.start();
  return session;
};
