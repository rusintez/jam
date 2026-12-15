export const CONTEXT_MIN_WIDTH = 240;
export const CONTEXT_MAX_WIDTH = 480;
export const CONTEXT_DEFAULT_WIDTH = 292;
export const CONTEXT_WIDTH_STORAGE_KEY = "shell-context-width";

export const clampContextWidth = (width: number) => {
  const rounded = Number.isFinite(width)
    ? Math.round(width)
    : CONTEXT_DEFAULT_WIDTH;
  return Math.min(CONTEXT_MAX_WIDTH, Math.max(CONTEXT_MIN_WIDTH, rounded));
};

export const parseContextWidth = (value: string | null | undefined): number => {
  if (!value) return CONTEXT_DEFAULT_WIDTH;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0
    ? clampContextWidth(parsed)
    : CONTEXT_DEFAULT_WIDTH;
};
