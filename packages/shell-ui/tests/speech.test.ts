import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  applySpeechTranscript,
  buildSpeechListenUrl,
  createPcm16Framer,
  encodePcm16,
  mergeSpeechTranscript,
  parseSpeechLanguage,
  parseSpeechServerMessage,
  readSpeechLanguage,
  resampleTo16k,
  SPEECH_LANGUAGE_STORAGE_KEY,
  speechErrorMessage,
  speechLanguageOption,
  speechProviderReady,
  speechStreamLanguage,
  writeSpeechLanguage,
} from "../src/shell/engine/speech";

describe("speech languages", () => {
  it("defaults to auto detection and supports English and Russian overrides", () => {
    assert.equal(parseSpeechLanguage("auto"), "auto");
    assert.equal(parseSpeechLanguage("ru"), "ru");
    assert.equal(parseSpeechLanguage("en"), "en");
    assert.equal(parseSpeechLanguage("de"), "auto");
    assert.equal(parseSpeechLanguage(null), "auto");
    assert.equal(speechLanguageOption("auto").shortLabel, "AUTO");
    assert.equal(speechLanguageOption("ru").nativeLabel, "Русский");
    assert.equal(speechLanguageOption("en").shortLabel, "EN");
    assert.equal(speechStreamLanguage("auto", "ru-RU"), "ru");
    assert.equal(speechStreamLanguage("auto", "en-US"), "en");
    assert.equal(speechStreamLanguage("ru", "en-US"), "ru");
  });

  it("reads and writes the stored language defensively", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    };
    assert.equal(readSpeechLanguage(storage), "auto");
    writeSpeechLanguage(storage, "ru");
    assert.equal(values.get(SPEECH_LANGUAGE_STORAGE_KEY), "ru");
    assert.equal(readSpeechLanguage(storage), "ru");
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    assert.equal(readSpeechLanguage(broken), "auto");
    assert.doesNotThrow(() => writeSpeechLanguage(broken, "ru"));
  });
});

describe("speech provider readiness", () => {
  it("checks provider readiness for cloud and stream speech", () => {
    assert.equal(
      speechProviderReady(
        { enabled: true, provider: "cloudflare", wsUrl: null },
        { transcribe: true },
      ),
      true,
    );
    assert.equal(
      speechProviderReady(
        { enabled: true, provider: "cloudflare", wsUrl: null },
        { transcribe: false },
      ),
      false,
    );
    assert.equal(
      speechProviderReady(
        { enabled: true, provider: "oxwhisper", wsUrl: "wss://stt" },
        { transcribe: false },
      ),
      true,
    );
  });
});

describe("speech endpoint urls", () => {
  it("builds a listening url for both languages", () => {
    const en = new URL(buildSpeechListenUrl("wss://stt.example.com", "en"));
    assert.equal(en.protocol, "wss:");
    assert.equal(en.pathname, "/v1/listen");
    assert.equal(en.searchParams.get("language"), "en");
    assert.equal(en.searchParams.get("interim_results"), "true");
    assert.equal(en.searchParams.get("vad"), "true");
    assert.equal(en.searchParams.get("encoding"), "pcm_s16le");
    assert.equal(en.searchParams.get("sample_rate"), "16000");

    const ru = new URL(
      buildSpeechListenUrl("ws://127.0.0.1:8092/v1/listen?token=t", "ru"),
    );
    assert.equal(ru.pathname, "/v1/listen");
    assert.equal(ru.searchParams.get("language"), "ru");
    assert.equal(ru.searchParams.get("token"), "t");
  });

  it("rejects non-websocket endpoints", () => {
    assert.throws(
      () => buildSpeechListenUrl("https://stt.example.com", "en"),
      /ws:\/\/ or wss:\/\//,
    );
    assert.throws(() => buildSpeechListenUrl("not a url", "en"));
  });
});

describe("speech result frames", () => {
  it("parses final and interim result frames", () => {
    assert.deepEqual(
      parseSpeechServerMessage(
        JSON.stringify({
          type: "Results",
          is_final: true,
          speech_final: false,
          from_finalize: true,
          channel: { alternatives: [{ transcript: "Привет мир" }] },
        }),
      ),
      {
        type: "results",
        transcript: "Привет мир",
        isFinal: true,
        speechFinal: false,
        fromFinalize: true,
      },
    );
    assert.deepEqual(
      parseSpeechServerMessage(
        JSON.stringify({ type: "Results", is_final: false }),
      ),
      {
        type: "results",
        transcript: "",
        isFinal: false,
        speechFinal: false,
        fromFinalize: false,
      },
    );
  });

  it("merges committed segments and interim text", () => {
    assert.equal(mergeSpeechTranscript([], ""), "");
    assert.equal(
      mergeSpeechTranscript([" Hello ", ""], "world  "),
      "Hello world",
    );
    assert.equal(mergeSpeechTranscript(["One", "two"], ""), "One two");
  });
});

describe("speech control frames", () => {
  it("parses errors and rejects invalid frames", () => {
    assert.deepEqual(parseSpeechServerMessage('{"type":"SpeechStarted"}'), {
      type: "speech_started",
    });
    assert.deepEqual(parseSpeechServerMessage('{"type":"CloseStream"}'), {
      type: "close_stream",
    });
    assert.deepEqual(
      parseSpeechServerMessage('{"type":"Error","message":"busy"}'),
      { type: "error", message: "busy" },
    );
    assert.deepEqual(parseSpeechServerMessage('{"type":"Error"}'), {
      type: "error",
      message: "Speech-to-text error",
    });
    assert.equal(parseSpeechServerMessage("not json"), null);
    assert.equal(parseSpeechServerMessage('{"type":"Metadata"}'), null);
    assert.equal(parseSpeechServerMessage("[]"), null);
  });
});

describe("speech composer insertion", () => {
  it("inserts with natural spacing and leaves surrounding text intact", () => {
    assert.equal(
      applySpeechTranscript({ before: "Hello", after: "" }, "world"),
      "Hello world",
    );
    assert.equal(
      applySpeechTranscript({ before: "Hello ", after: "" }, "world"),
      "Hello world",
    );
    assert.equal(
      applySpeechTranscript({ before: "", after: "next" }, "Привет"),
      "Привет next",
    );
    assert.equal(
      applySpeechTranscript({ before: "See", after: "." }, "this"),
      "See this.",
    );
    assert.equal(
      applySpeechTranscript({ before: "Draft: ", after: " end" }, ""),
      "Draft:  end",
    );
  });
});

describe("speech audio encoding", () => {
  it("encodes signed 16-bit little-endian PCM", () => {
    const bytes = encodePcm16(new Float32Array([0, 1, -1, 0.5]));
    assert.deepEqual(
      Array.from(bytes),
      [0, 0, 0xff, 0x7f, 0x00, 0x80, 0x00, 0x40],
    );
  });

  it("resamples 48 kHz input to 16 kHz", () => {
    const input = new Float32Array([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(Array.from(resampleTo16k(input, 48000)), [0, 3, 6]);
    assert.equal(resampleTo16k(input, 16000), input);
    assert.equal(resampleTo16k(input, 0), input);
    assert.equal(resampleTo16k(new Float32Array(), 48000).length, 0);
  });

  it("frames PCM into 100ms chunks and flushes the tail", () => {
    const frames: Uint8Array[] = [];
    const framer = createPcm16Framer(bytes => frames.push(bytes), 2);
    framer.push(new Float32Array([0.5, -0.5, 1]));
    assert.equal(frames.length, 1);
    assert.equal(frames[0]!.length, 4);
    framer.flush();
    assert.equal(frames.length, 2);
    assert.equal(frames[1]!.length, 2);
    framer.flush();
    assert.equal(frames.length, 2);
  });

  it("maps microphone errors to readable messages", () => {
    assert.equal(
      speechErrorMessage(new DOMException("no", "NotAllowedError")),
      "Microphone permission was denied.",
    );
    assert.equal(
      speechErrorMessage(new DOMException("none", "NotFoundError")),
      "No microphone was found.",
    );
    assert.equal(speechErrorMessage(new Error("Server busy")), "Server busy");
    assert.equal(speechErrorMessage("nope"), "Speech-to-text failed.");
  });
});
