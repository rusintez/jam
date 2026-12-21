import {
  MICROSOFT_CONNECT_LIMITATIONS,
  microsoftConnectCapabilities,
  sealSecret,
  unsealSecret,
  type IMicrosoftConnectionSummary,
} from "@uikit/connect";
import {
  zMicrosoftConnectStatus,
  type IMicrosoftConnectStatus,
} from "../contracts";
import type { Env } from "../env";
import { ShellServiceError } from "../mcp/service/core";
import { connectStorageSecret, microsoftConnectConfigured } from "./config";

export type IMicrosoftConnectionRow = {
  account_id: string;
  connected_by_user_id: string;
  provider_account_id: string;
  microsoft_email: string;
  access_token_enc: string;
  refresh_token_enc: string;
  token_expires_at: number;
  scopes_json: string;
  needs_reconnect: number;
  last_error: string | null;
  created_at: number;
  updated_at: number;
};

const parseScopes = (raw: string) => {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (value): value is string => typeof value === "string",
      );
    }
  } catch {
    // Ignore malformed scope data.
  }
  return [];
};

export const getMicrosoftConnectionRow = (db: D1Database, accountId: string) =>
  db
    .prepare("SELECT * FROM microsoft_connections WHERE account_id = ?")
    .bind(accountId)
    .first<IMicrosoftConnectionRow>();

export const microsoftConnectionAad = (accountId: string) =>
  `microsoft-connect:${accountId}`;

export const sealMicrosoftToken = (
  env: Env,
  accountId: string,
  token: string,
) =>
  sealSecret(
    connectStorageSecret(env),
    token,
    microsoftConnectionAad(accountId),
  );

export const unsealMicrosoftToken = (
  env: Env,
  accountId: string,
  sealed: string,
) =>
  unsealSecret(
    connectStorageSecret(env),
    sealed,
    microsoftConnectionAad(accountId),
  );

const UPSERT_CONNECTION_SQL = `INSERT INTO microsoft_connections
  (account_id, connected_by_user_id, provider_account_id, microsoft_email,
   access_token_enc, refresh_token_enc, token_expires_at, scopes_json,
   needs_reconnect, last_error, created_at, updated_at)
 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
 ON CONFLICT(account_id) DO UPDATE SET
   connected_by_user_id = excluded.connected_by_user_id,
   provider_account_id = excluded.provider_account_id,
   microsoft_email = excluded.microsoft_email,
   access_token_enc = excluded.access_token_enc,
   refresh_token_enc = excluded.refresh_token_enc,
   token_expires_at = excluded.token_expires_at,
   scopes_json = excluded.scopes_json,
   needs_reconnect = 0,
   last_error = NULL,
   updated_at = excluded.updated_at`;

export const saveMicrosoftConnection = async (
  env: Env,
  input: {
    accountId: string;
    connectedByUserId: string;
    providerAccountId: string;
    microsoftEmail: string;
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    scopes: string[];
  },
) => {
  const now = Date.now();
  const [accessEnc, refreshEnc] = await Promise.all([
    sealMicrosoftToken(env, input.accountId, input.accessToken),
    sealMicrosoftToken(env, input.accountId, input.refreshToken),
  ]);
  await env.DB.prepare(UPSERT_CONNECTION_SQL)
    .bind(
      input.accountId,
      input.connectedByUserId,
      input.providerAccountId,
      input.microsoftEmail,
      accessEnc,
      refreshEnc,
      input.expiresAt,
      JSON.stringify(input.scopes),
      now,
      now,
    )
    .run();
};

export const updateMicrosoftConnectionTokens = async (
  env: Env,
  accountId: string,
  input: {
    accessToken: string;
    refreshToken: string | null;
    expiresAt: number;
    scopes?: string[];
  },
) => {
  const accessEnc = await sealMicrosoftToken(env, accountId, input.accessToken);
  const refreshEnc = input.refreshToken
    ? await sealMicrosoftToken(env, accountId, input.refreshToken)
    : null;
  const scopesJson = input.scopes ? JSON.stringify(input.scopes) : null;
  await env.DB.prepare(
    `UPDATE microsoft_connections
     SET access_token_enc = ?,
         refresh_token_enc = COALESCE(?, refresh_token_enc),
         token_expires_at = ?,
         scopes_json = COALESCE(?, scopes_json),
         needs_reconnect = 0, last_error = NULL, updated_at = ?
     WHERE account_id = ?`,
  )
    .bind(
      accessEnc,
      refreshEnc,
      input.expiresAt,
      scopesJson,
      Date.now(),
      accountId,
    )
    .run();
};

export const markMicrosoftReconnectNeeded = async (
  env: Env,
  accountId: string,
  error: string,
) => {
  await env.DB.prepare(
    `UPDATE microsoft_connections
     SET needs_reconnect = 1, last_error = ?, updated_at = ?
     WHERE account_id = ?`,
  )
    .bind(error.slice(0, 500), Date.now(), accountId)
    .run();
};

export const deleteMicrosoftConnection = async (
  env: Env,
  accountId: string,
) => {
  await env.DB.prepare("DELETE FROM microsoft_connections WHERE account_id = ?")
    .bind(accountId)
    .run();
};

export const microsoftConnectionSummary = async (
  env: Env,
  accountId: string,
): Promise<IMicrosoftConnectionSummary> => {
  const configured = microsoftConnectConfigured(env);
  const row = await getMicrosoftConnectionRow(env.DB, accountId);
  if (!row) {
    return {
      configured,
      connected: false,
      microsoftEmail: null,
      scopes: [],
      needsReconnect: false,
      lastError: null,
      connectedAt: null,
    };
  }
  return {
    configured,
    connected: configured && !row.needs_reconnect,
    microsoftEmail: row.microsoft_email,
    scopes: parseScopes(row.scopes_json),
    needsReconnect: Boolean(row.needs_reconnect),
    lastError: row.last_error,
    connectedAt: row.created_at,
  };
};

export const describeMicrosoftConnectStatus = async (
  env: Env,
  accountId: string,
): Promise<IMicrosoftConnectStatus> => {
  const summary = await microsoftConnectionSummary(env, accountId);
  return zMicrosoftConnectStatus.parse({
    ...summary,
    capabilities: microsoftConnectCapabilities(summary.scopes),
    limitations: [...MICROSOFT_CONNECT_LIMITATIONS],
  });
};

export const requireMicrosoftConnectionRow = async (
  env: Env,
  accountId: string,
) => {
  const row = await getMicrosoftConnectionRow(env.DB, accountId);
  if (!row) {
    throw new ShellServiceError(
      "Microsoft 365 is not connected for this account. Connect it in Library → Connectors.",
      409,
    );
  }
  if (row.needs_reconnect) {
    throw new ShellServiceError(
      "Microsoft 365 needs to be reconnected in Library → Connectors.",
      409,
    );
  }
  return row;
};
