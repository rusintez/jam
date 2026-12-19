import type { ISpeechConfig } from "../contracts";
import type { Env } from "../env";

const speechUrlOf = (raw: string | undefined): string | null => {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "ws:" || url.protocol === "wss:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
};

export const getSpeechConfig = (
  env: Pick<Env, "OXWHISPER_URL">,
): ISpeechConfig => {
  const wsUrl = speechUrlOf(env.OXWHISPER_URL);
  return { enabled: Boolean(wsUrl), wsUrl };
};
