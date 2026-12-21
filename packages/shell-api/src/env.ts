export type Env = {
  DB: D1Database;
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  AI: Ai;
  BRAND_BROWSER?: BrowserRun;
  WORKSPACE: DurableObjectNamespace;
  THREAD: DurableObjectNamespace;
  COS: DurableObjectNamespace;
  COMPUTER: DurableObjectNamespace;
  BOARDS: DurableObjectNamespace;
  ENVIRONMENT?: string;
  SHELL_APP_ORIGIN?: string;
  AUTH_ORIGIN?: string;
  SESSION_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_CONNECT_CLIENT_ID?: string;
  GOOGLE_CONNECT_CLIENT_SECRET?: string;
  MICROSOFT_CONNECT_CLIENT_ID?: string;
  MICROSOFT_CONNECT_CLIENT_SECRET?: string;
  MICROSOFT_CONNECT_TENANT_ID?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_MODEL?: string;
  SPRITE_TOKEN?: string;
  SPRITES_TOKEN?: string;
  SPRITE_API_URL?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  DESKTOP_ORIGIN?: string;
  DESKTOP_COOKIE_DOMAIN?: string;
  PREVIEW_ORIGIN?: string;
  SITES_DOMAIN?: string;
  OXWHISPER_URL?: string;
};

export type AppEnv = {
  Bindings: Env;
  Variables: {
    userId: string;
    user: import("./db/rows").IUserRow;
  };
};
