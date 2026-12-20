import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  bytesToBase64,
  transcribeSpeechAudio,
  WHISPER_MODEL,
} from "../src/speech/transcribe";

describe("speech transcription", () => {
  it("encodes audio bytes as base64", () => {
    assert.equal(bytesToBase64(new Uint8Array([104, 105])), "aGk=");
  });

  it("calls Workers AI Whisper with language and returns trimmed text", async () => {
    const calls: Array<{ model: string; input: Record<string, unknown> }> = [];
    const env = {
      AI: {
        run: async (model: string, input: Record<string, unknown>) => {
          calls.push({ model, input });
          return { text: "  Привет, мир  " };
        },
      },
    } as never;
    const audio = new TextEncoder().encode("abc").buffer;
    const text = await transcribeSpeechAudio(env, audio, "ru");
    assert.equal(text, "Привет, мир");
    assert.equal(calls[0]?.model, WHISPER_MODEL);
    assert.equal(calls[0]?.input.language, "ru");
    assert.equal(calls[0]?.input.task, "transcribe");
    assert.equal(calls[0]?.input.audio, "YWJj");
  });

  it("omits language for auto-detection", async () => {
    const calls: Array<{ input: Record<string, unknown> }> = [];
    const env = {
      AI: {
        run: async (_model: string, input: Record<string, unknown>) => {
          calls.push({ input });
          return { text: " detected " };
        },
      },
    } as never;
    const text = await transcribeSpeechAudio(
      env,
      new TextEncoder().encode("abc").buffer,
      "auto",
    );
    assert.equal(text, "detected");
    assert.equal("language" in (calls[0]?.input ?? {}), false);
  });
});
