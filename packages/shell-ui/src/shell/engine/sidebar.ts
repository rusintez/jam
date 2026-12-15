export const SIDEBAR_MIN_WIDTH = 240;
export const SIDEBAR_MAX_WIDTH = 480;
export const SIDEBAR_DEFAULT_WIDTH = 272;
export const SIDEBAR_WIDTH_STORAGE_KEY = "shell-sidebar-width";

export const clampSidebarWidth = (width: number) => {
  const rounded = Number.isFinite(width)
    ? Math.round(width)
    : SIDEBAR_DEFAULT_WIDTH;
  return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, rounded));
};

export const parseSidebarWidth = (value: string | null | undefined): number => {
  if (!value) return SIDEBAR_DEFAULT_WIDTH;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0
    ? clampSidebarWidth(parsed)
    : SIDEBAR_DEFAULT_WIDTH;
};
