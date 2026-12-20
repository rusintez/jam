import { z } from "zod";

export const zSpeechLanguage = z.enum(["auto", "en", "ru"]);
export type ISpeechLanguage = z.infer<typeof zSpeechLanguage>;

export const zSpeechProvider = z.enum(["cloudflare", "oxwhisper"]);
export type ISpeechProvider = z.infer<typeof zSpeechProvider>;

export const zSpeechConfig = z.object({
  enabled: z.boolean(),
  provider: zSpeechProvider.nullable(),
  wsUrl: z.string().min(1).nullable(),
});
export type ISpeechConfig = z.infer<typeof zSpeechConfig>;

export const zSpeechTranscription = z.object({
  text: z.string(),
});
export type ISpeechTranscription = z.infer<typeof zSpeechTranscription>;
