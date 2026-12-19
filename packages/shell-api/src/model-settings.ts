import type { IModelId, IThinkingLevel } from "./contracts";

export const MODEL_IDS: readonly IModelId[] = [
  "deepseek-flash",
  "deepseek-v4-pro",
];
export const THINKING_LEVELS: readonly IThinkingLevel[] = [
  "low",
  "high",
  "max",
];
export const DEFAULT_MODEL_ID: IModelId = "deepseek-flash";
export const DEFAULT_THINKING_LEVEL: IThinkingLevel = "low";

export type IModelRunSettings = {
  modelId: IModelId;
  thinkingLevel: IThinkingLevel;
  contextWindow: number;
};

export const parseModelId = (value: unknown): IModelId | null => {
  if (value === "deepseek-flash" || value === "deepseek-v4-pro") return value;
  return null;
};

export const parseThinkingLevel = (value: unknown): IThinkingLevel | null => {
  if (value === "low" || value === "high" || value === "max") return value;
  return null;
};

export const thinkingLevelsFor = (
  modelId: IModelId,
): readonly IThinkingLevel[] =>
  modelId === "deepseek-v4-pro" ? ["high", "max"] : THINKING_LEVELS;

export const normalizeThinkingLevel = (
  modelId: IModelId,
  value: unknown,
): IThinkingLevel => {
  const parsed = parseThinkingLevel(value);
  const allowed = thinkingLevelsFor(modelId);
  if (parsed && allowed.includes(parsed)) return parsed;
  return allowed[0] ?? DEFAULT_THINKING_LEVEL;
};
