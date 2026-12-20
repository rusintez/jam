export const PERF_STATS_STORAGE_KEY = "shell-perf-stats";

export type IPerfStatsStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export const readPerfStatsVisible = (
  storage?: IPerfStatsStorage | null,
): boolean => {
  try {
    return storage?.getItem(PERF_STATS_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};

export const writePerfStatsVisible = (
  storage: IPerfStatsStorage | null | undefined,
  visible: boolean,
): void => {
  try {
    storage?.setItem(PERF_STATS_STORAGE_KEY, visible ? "1" : "0");
  } catch {
    // Storage can be unavailable in private or embedded contexts.
  }
};
