export const COMPACTION_SETTINGS = {
  enabled: true,
  reserveTokens: 800_000,
  keepRecentTokens: 30_000,
  backgroundTokens: 50_000,
  modelOverrides: {
    "deepseek/deepseek-flash": {
      reserveTokens: 800_000,
      keepRecentTokens: 30_000,
      backgroundTokens: 50_000,
    },
    "deepseek/deepseek-v4-pro": {
      reserveTokens: 800_000,
      keepRecentTokens: 30_000,
      backgroundTokens: 50_000,
    },
  },
} as const;
