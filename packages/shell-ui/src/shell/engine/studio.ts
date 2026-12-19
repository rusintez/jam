export const STUDIO_MIN_WIDTH = 320;
export const STUDIO_MAX_WIDTH = 760;
export const STUDIO_DEFAULT_WIDTH = 460;
export const STUDIO_WIDTH_STORAGE_KEY = "shell-studio-width";

export const clampStudioWidth = (width: number) => {
  const rounded = Number.isFinite(width)
    ? Math.round(width)
    : STUDIO_DEFAULT_WIDTH;
  return Math.min(STUDIO_MAX_WIDTH, Math.max(STUDIO_MIN_WIDTH, rounded));
};

export const parseStudioWidth = (value: string | null | undefined): number => {
  if (!value) return STUDIO_DEFAULT_WIDTH;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0
    ? clampStudioWidth(parsed)
    : STUDIO_DEFAULT_WIDTH;
};
