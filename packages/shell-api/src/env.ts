export type Env = {
  DB: D1Database;
  BUCKET: R2Bucket;
  AI: Ai;
  WORKSPACE: DurableObjectNamespace;
  THREAD: DurableObjectNamespace;
  COS: DurableObjectNamespace;
  COMPUTER: DurableObjectNamespace;
  ENVIRONMENT?: string;
  SHELL_APP_ORIGIN?: string;
  AUTH_ORIGIN?: string;
  SESSION_SECRET?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_MODEL?: string;
  SHELL_DEV_USER_EMAIL?: string;
  SPRITE_TOKEN?: string;
  SPRITES_TOKEN?: string;
  SPRITE_API_URL?: string;
};

export type AppEnv = {
  Bindings: Env;
  Variables: {
    userId: string;
    user: import("./db/rows").IUserRow;
  };
};
