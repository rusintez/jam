import type { ISpeechLanguage } from "../contracts";
import type { Env } from "../env";

export const WHISPER_MODEL = "@cf/openai/whisper-large-v3-turbo";
export const MAX_SPEECH_AUDIO_BYTES = 8 * 1024 * 1024;
const BASE64_CHUNK = 0x8000;

export const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + BASE64_CHUNK),
    );
  }
  return btoa(binary);
};

export const transcribeSpeechAudio = async (
  env: Pick<Env, "AI">,
  audio: ArrayBuffer,
  language: ISpeechLanguage,
): Promise<string> => {
  const result = await env.AI.run(WHISPER_MODEL, {
    audio: bytesToBase64(new Uint8Array(audio)),
    task: "transcribe",
    ...(language === "auto" ? {} : { language }),
    vad_filter: true,
    condition_on_previous_text: false,
  });
  const text =
    result && typeof result === "object" && "text" in result ? result.text : "";
  return typeof text === "string" ? text.trim() : "";
};
