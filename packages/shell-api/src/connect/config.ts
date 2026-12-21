import {
  GOOGLE_CONNECT_CALLBACK_PATH,
  MICROSOFT_CONNECT_CALLBACK_PATH,
  type IGoogleOAuthConfig,
  type IMicrosoftOAuthConfig,
} from "@uikit/connect";
import type { Env } from "../env";

export const CONNECT_STATE_COOKIE = "shell_google_connect_state";
export const MICROSOFT_CONNECT_STATE_COOKIE = "shell_microsoft_connect_state";
export const CONNECT_STATE_SECONDS = 600;
export const CONNECT_COOKIE_PATH = "/api/shell/connect";

export const connectAppOrigin = (env: Env) =>
  (
    env.AUTH_ORIGIN ??
    env.SHELL_APP_ORIGIN?.split(",")[0]?.trim() ??
    "http://localhost:5175"
  ).replace(/\/+$/, "");

export const googleConnectConfig = (env: Env): IGoogleOAuthConfig | null => {
  const clientId = env.GOOGLE_CONNECT_CLIENT_ID;
  const clientSecret = env.GOOGLE_CONNECT_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    redirectUri: `${connectAppOrigin(env)}${GOOGLE_CONNECT_CALLBACK_PATH}`,
  };
};

export const googleConnectConfigured = (env: Env) =>
  Boolean(googleConnectConfig(env) && env.SESSION_SECRET);

export const microsoftConnectConfig = (
  env: Env,
): IMicrosoftOAuthConfig | null => {
  const clientId = env.MICROSOFT_CONNECT_CLIENT_ID;
  const clientSecret = env.MICROSOFT_CONNECT_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    redirectUri: `${connectAppOrigin(env)}${MICROSOFT_CONNECT_CALLBACK_PATH}`,
    tenant: env.MICROSOFT_CONNECT_TENANT_ID?.trim() || "common",
  };
};

export const microsoftConnectConfigured = (env: Env) =>
  Boolean(microsoftConnectConfig(env) && env.SESSION_SECRET);

export const connectStorageSecret = (env: Env) => {
  if (!env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is required to store Google connections");
  }
  return env.SESSION_SECRET;
};
