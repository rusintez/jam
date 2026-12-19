import { z } from "zod";

export const zSpeechConfig = z.object({
  enabled: z.boolean(),
  wsUrl: z.string().min(1).nullable(),
});
export type ISpeechConfig = z.infer<typeof zSpeechConfig>;
