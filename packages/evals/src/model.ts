import { existsSync, readFileSync } from "node:fs";
import { createModels } from "@earendil-works/pi-ai/models";
import { deepseekProvider } from "@earendil-works/pi-ai/providers/deepseek";
import { googleProvider } from "@earendil-works/pi-ai/providers/google";
import type { ModelThinkingLevel, Models } from "@earendil-works/pi-ai";

export type IEvalModelConfig = {
  provider: string;
  modelId: string;
  thinkingLevel: ModelThinkingLevel;
};

const PROVIDER_KEYS: Readonly<Record<string, string>> = {
  deepseek: "DEEPSEEK_API_KEY",
  google: "GEMINI_API_KEY",
};

const DEFAULT_MODELS: Readonly<Record<string, string>> = {
  deepseek: "deepseek-flash",
  google: "gemini-3.5-flash-lite",
};

const DEV_VARS_PATH = new URL("../../api/.dev.vars", import.meta.url);

const parseDevVars = (text: string) =>
  Object.fromEntries(
    text.split(/\r?\n/).flatMap(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return [];
      const split = trimmed.indexOf("=");
      if (split <= 0) return [];
      return [
        [
          trimmed.slice(0, split).trim(),
          trimmed
            .slice(split + 1)
            .trim()
            .replace(/^["']|["']$/g, ""),
        ],
      ];
    }),
  );

const loadDevVars = () => {
  if (!existsSync(DEV_VARS_PATH)) return;
  const values = parseDevVars(readFileSync(DEV_VARS_PATH, "utf8"));
  for (const [name, value] of Object.entries(values)) {
    if (process.env[name] === undefined) process.env[name] = value;
  }
};

const ensureProviderKey = (provider: string) => {
  const name = PROVIDER_KEYS[provider];
  if (!name) return;
  if (process.env[name]) return;
  throw new Error(
    `Missing ${name} for eval provider "${provider}". Set it in the environment or packages/api/.dev.vars.`,
  );
};

export const resolveModelConfig = (): IEvalModelConfig => {
  const provider = process.env.EVAL_PROVIDER?.trim() || "deepseek";
  const modelId = process.env.EVAL_MODEL?.trim() || DEFAULT_MODELS[provider];
  if (!modelId) {
    throw new Error(
      `Set EVAL_MODEL for eval provider "${provider}" (no default model is configured).`,
    );
  }
  const thinkingLevel = (process.env.EVAL_THINKING_LEVEL?.trim() ||
    "low") as ModelThinkingLevel;
  return { provider, modelId, thinkingLevel };
};

export const createEvalModels = (config: IEvalModelConfig): Models => {
  loadDevVars();
  ensureProviderKey(config.provider);
  const models = createModels();
  if (config.provider === "deepseek") models.setProvider(deepseekProvider());
  else if (config.provider === "google") models.setProvider(googleProvider());
  else {
    throw new Error(
      `Unsupported eval provider "${config.provider}". Use "deepseek" or "google".`,
    );
  }
  return models;
};
