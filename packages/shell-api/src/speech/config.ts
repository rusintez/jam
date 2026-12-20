import type { ISpeechConfig } from "../contracts";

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

type ISpeechConfigEnv = {
  OXWHISPER_URL?: string;
  AI?: unknown;
};

export const getSpeechConfig = (env: ISpeechConfigEnv): ISpeechConfig => {
  const wsUrl = speechUrlOf(env.OXWHISPER_URL);
  const provider = env.AI ? "cloudflare" : wsUrl ? "oxwhisper" : null;
  return { enabled: Boolean(provider), provider, wsUrl };
};
