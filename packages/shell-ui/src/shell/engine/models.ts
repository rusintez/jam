import type {
  IModelId,
  IThinkingLevel,
  IThreadSummary,
  IWorkspace,
} from "@uikit/shell-api/contracts";

export const DEFAULT_MODEL_ID: IModelId = "deepseek-flash";
export const DEFAULT_THINKING_LEVEL: IThinkingLevel = "low";

export type IModelOption = {
  id: IModelId;
  label: string;
  shortLabel: string;
  description: string;
};

export const MODEL_OPTIONS: readonly IModelOption[] = [
  {
    id: "deepseek-flash",
    label: "DeepSeek V4.1 Flash",
    shortLabel: "Flash",
    description: "Fast · vision · 1M context",
  },
  {
    id: "deepseek-v4-pro",
    label: "DeepSeek V4 Pro",
    shortLabel: "Pro",
    description: "Pro reasoning · text-only · 1M context",
  },
];

export const THINKING_OPTIONS: readonly {
  id: IThinkingLevel;
  label: string;
  description: string;
}[] = [
  { id: "low", label: "Low", description: "Fastest response" },
  { id: "high", label: "High", description: "Deeper reasoning" },
  { id: "max", label: "Max", description: "Maximum reasoning effort" },
];

export const thinkingLevelsFor = (
  modelId: IModelId,
): readonly IThinkingLevel[] =>
  modelId === "deepseek-v4-pro" ? ["high", "max"] : ["low", "high", "max"];

export const isModelId = (
  value: string | null | undefined,
): value is IModelId =>
  typeof value === "string" &&
  MODEL_OPTIONS.some(option => option.id === value);

export const isThinkingLevel = (
  value: string | null | undefined,
): value is IThinkingLevel =>
  typeof value === "string" &&
  THINKING_OPTIONS.some(option => option.id === value);

export const normalizeThinkingLevel = (
  modelId: IModelId,
  level: IThinkingLevel | undefined,
): IThinkingLevel =>
  level && thinkingLevelsFor(modelId).includes(level)
    ? level
    : (thinkingLevelsFor(modelId)[0] ?? DEFAULT_THINKING_LEVEL);

export const modelOptionOf = (modelId: IModelId): IModelOption =>
  MODEL_OPTIONS.find(option => option.id === modelId) ?? MODEL_OPTIONS[0]!;

export const modelLabelOf = (value: string | undefined) =>
  isModelId(value) ? modelOptionOf(value).label : value;

export const thinkingLabelOf = (level: IThinkingLevel): string =>
  THINKING_OPTIONS.find(option => option.id === level)?.label ?? level;

const accountModelOf = (
  account: Pick<IWorkspace, "defaultModelId" | "defaultThinkingLevel"> | null,
) => ({
  modelId: account?.defaultModelId ?? DEFAULT_MODEL_ID,
  thinkingLevel:
    account?.defaultThinkingLevel ??
    (account?.defaultModelId === "deepseek-v4-pro"
      ? "high"
      : DEFAULT_THINKING_LEVEL),
});

export const effectiveModelSettings = (
  thread?: Pick<IThreadSummary, "modelId" | "thinkingLevel"> | null,
  account?: Pick<IWorkspace, "defaultModelId" | "defaultThinkingLevel"> | null,
) => {
  const fallback = accountModelOf(account ?? null);
  const modelId = thread?.modelId ?? fallback.modelId;
  const thinkingLevel = normalizeThinkingLevel(
    modelId,
    thread?.thinkingLevel ?? fallback.thinkingLevel,
  );
  return { modelId, thinkingLevel } as const;
};
