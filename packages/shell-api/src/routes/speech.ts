import { Hono } from "hono";
import { zSpeechTranscription } from "../contracts";
import type { AppEnv } from "../env";
import { getSpeechConfig } from "../speech/config";
import {
  MAX_SPEECH_AUDIO_BYTES,
  transcribeSpeechAudio,
} from "../speech/transcribe";

export const speech = new Hono<AppEnv>();

const uploadLanguage = (value: FormDataEntryValue | null) => {
  if (value === "en" || value === "ru") return value;
  return "auto" as const;
};

speech.get("/config", c => c.json(getSpeechConfig(c.env)));

speech.post("/transcribe", async c => {
  const form = await c.req.formData().catch(() => null);
  if (!form) return c.json({ error: "Invalid audio upload" }, 400);
  const audio = form.get("audio");
  if (!(audio instanceof Blob)) {
    return c.json({ error: "Audio is required" }, 400);
  }
  if (audio.size === 0) return c.json({ error: "Audio is empty" }, 400);
  if (audio.size > MAX_SPEECH_AUDIO_BYTES) {
    return c.json({ error: "Audio recording is too long" }, 413);
  }
  const language = uploadLanguage(form.get("language"));
  try {
    const text = await transcribeSpeechAudio(
      c.env,
      await audio.arrayBuffer(),
      language,
    );
    return c.json(zSpeechTranscription.parse({ text }));
  } catch (error) {
    console.error(
      "speech transcription failed",
      error instanceof Error ? error.stack : error,
    );
    return c.json({ error: "Speech transcription failed" }, 502);
  }
});
