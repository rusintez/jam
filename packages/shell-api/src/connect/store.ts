import {
  GOOGLE_CONNECT_LIMITATIONS,
  googleConnectCapabilities,
  sealSecret,
  unsealSecret,
  type IGoogleCalendarRecord,
  type IGoogleCalendarStore,
  type IGoogleConnectionSummary,
} from "@uikit/connect";
import { zGoogleConnectStatus, type IGoogleConnectStatus } from "../contracts";
import type { Env } from "../env";
import { ShellServiceError } from "../mcp/service/core";
import { connectStorageSecret, googleConnectConfigured } from "./config";

export type IGoogleConnectionRow = {
  account_id: string;
  connected_by_user_id: string;
  provider_account_id: string;
  google_email: string;
  access_token_enc: string;
  refresh_token_enc: string;
  token_expires_at: number;
  scopes_json: string;
  needs_reconnect: number;
  last_error: string | null;
  created_at: number;
  updated_at: number;
};

type ICalendarRow = {
  account_id: string;
  calendar_id: string;
  summary: string;
  time_zone: string | null;
  created_at: number;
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

export const getGoogleConnectionRow = (db: D1Database, accountId: string) =>
  db
    .prepare("SELECT * FROM google_connections WHERE account_id = ?")
    .bind(accountId)
    .first<IGoogleConnectionRow>();

export const googleConnectionAad = (accountId: string) =>
  `google-connect:${accountId}`;

export const sealGoogleToken = (env: Env, accountId: string, token: string) =>
  sealSecret(connectStorageSecret(env), token, googleConnectionAad(accountId));

export const unsealGoogleToken = (
  env: Env,
  accountId: string,
  sealed: string,
) =>
  unsealSecret(
    connectStorageSecret(env),
    sealed,
    googleConnectionAad(accountId),
  );

const UPSERT_CONNECTION_SQL = `INSERT INTO google_connections
  (account_id, connected_by_user_id, provider_account_id, google_email,
   access_token_enc, refresh_token_enc, token_expires_at, scopes_json,
   needs_reconnect, last_error, created_at, updated_at)
 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
 ON CONFLICT(account_id) DO UPDATE SET
   connected_by_user_id = excluded.connected_by_user_id,
   provider_account_id = excluded.provider_account_id,
   google_email = excluded.google_email,
   access_token_enc = excluded.access_token_enc,
   refresh_token_enc = excluded.refresh_token_enc,
   token_expires_at = excluded.token_expires_at,
   scopes_json = excluded.scopes_json,
   needs_reconnect = 0,
   last_error = NULL,
   updated_at = excluded.updated_at`;

export const saveGoogleConnection = async (
  env: Env,
  input: {
    accountId: string;
    connectedByUserId: string;
    providerAccountId: string;
    googleEmail: string;
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    scopes: string[];
  },
) => {
  const now = Date.now();
  const [accessEnc, refreshEnc] = await Promise.all([
    sealGoogleToken(env, input.accountId, input.accessToken),
    sealGoogleToken(env, input.accountId, input.refreshToken),
  ]);
  await env.DB.prepare(UPSERT_CONNECTION_SQL)
    .bind(
      input.accountId,
      input.connectedByUserId,
      input.providerAccountId,
      input.googleEmail,
      accessEnc,
      refreshEnc,
      input.expiresAt,
      JSON.stringify(input.scopes),
      now,
      now,
    )
    .run();
};

export const updateGoogleConnectionTokens = async (
  env: Env,
  accountId: string,
  input: {
    accessToken: string;
    refreshToken: string | null;
    expiresAt: number;
    scopes?: string[];
  },
) => {
  const accessEnc = await sealGoogleToken(env, accountId, input.accessToken);
  const refreshEnc = input.refreshToken
    ? await sealGoogleToken(env, accountId, input.refreshToken)
    : null;
  const scopesJson = input.scopes ? JSON.stringify(input.scopes) : null;
  await env.DB.prepare(
    `UPDATE google_connections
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

export const markGoogleReconnectNeeded = async (
  env: Env,
  accountId: string,
  error: string,
) => {
  await env.DB.prepare(
    `UPDATE google_connections
     SET needs_reconnect = 1, last_error = ?, updated_at = ?
     WHERE account_id = ?`,
  )
    .bind(error.slice(0, 500), Date.now(), accountId)
    .run();
};

export const deleteGoogleConnection = async (env: Env, accountId: string) => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM google_connections WHERE account_id = ?").bind(
      accountId,
    ),
    env.DB.prepare(
      "DELETE FROM google_app_calendars WHERE account_id = ?",
    ).bind(accountId),
  ]);
};

const calendarRowView = (row: ICalendarRow): IGoogleCalendarRecord => ({
  calendarId: row.calendar_id,
  summary: row.summary,
  timeZone: row.time_zone,
  createdAt: row.created_at,
});

export const createD1GoogleCalendarStore = (
  db: D1Database,
): IGoogleCalendarStore => ({
  list: async accountId => {
    const rows = await db
      .prepare(
        "SELECT * FROM google_app_calendars WHERE account_id = ? ORDER BY created_at ASC",
      )
      .bind(accountId)
      .all<ICalendarRow>();
    return rows.results.map(calendarRowView);
  },
  remember: async (accountId, record) => {
    await db
      .prepare(
        `INSERT INTO google_app_calendars
          (account_id, calendar_id, summary, time_zone, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(account_id, calendar_id) DO UPDATE SET
           summary = excluded.summary, time_zone = excluded.time_zone`,
      )
      .bind(
        accountId,
        record.calendarId,
        record.summary,
        record.timeZone,
        record.createdAt,
      )
      .run();
  },
  forget: async (accountId, calendarId) => {
    await db
      .prepare(
        "DELETE FROM google_app_calendars WHERE account_id = ? AND calendar_id = ?",
      )
      .bind(accountId, calendarId)
      .run();
  },
});

export const googleConnectionSummary = async (
  env: Env,
  accountId: string,
): Promise<IGoogleConnectionSummary> => {
  const configured = googleConnectConfigured(env);
  const row = await getGoogleConnectionRow(env.DB, accountId);
  if (!row) {
    return {
      configured,
      connected: false,
      googleEmail: null,
      scopes: [],
      needsReconnect: false,
      lastError: null,
      connectedAt: null,
    };
  }
  return {
    configured,
    connected: configured && !row.needs_reconnect,
    googleEmail: row.google_email,
    scopes: parseScopes(row.scopes_json),
    needsReconnect: Boolean(row.needs_reconnect),
    lastError: row.last_error,
    connectedAt: row.created_at,
  };
};

export const describeGoogleConnectStatus = async (
  env: Env,
  accountId: string,
): Promise<IGoogleConnectStatus> => {
  const summary = await googleConnectionSummary(env, accountId);
  return zGoogleConnectStatus.parse({
    ...summary,
    capabilities: googleConnectCapabilities(summary.scopes),
    limitations: [...GOOGLE_CONNECT_LIMITATIONS],
  });
};

export const requireGoogleConnectionRow = async (
  env: Env,
  accountId: string,
) => {
  const row = await getGoogleConnectionRow(env.DB, accountId);
  if (!row) {
    throw new ShellServiceError(
      "Google Workspace is not connected for this account. Connect it in Library → Connectors.",
      409,
    );
  }
  if (row.needs_reconnect) {
    throw new ShellServiceError(
      "Google Workspace needs to be reconnected in Library → Connectors.",
      409,
    );
  }
  return row;
};
