import {
  exchangeGoogleCode,
  fetchGoogleUserInfo,
  GoogleOAuthError,
  refreshGoogleToken,
  revokeGoogleToken,
  type IGoogleOAuthConfig,
  type IGoogleToolContext,
} from "@uikit/connect";
import type { IGoogleConnectStatus } from "../contracts";
import type { Env } from "../env";
import {
  ensurePrincipal,
  requireWorkspace,
  ShellServiceError,
  writeAudit,
  type IMcpActor,
} from "../mcp/service/core";
import { googleConnectConfig } from "./config";
import {
  createD1GoogleCalendarStore,
  deleteGoogleConnection,
  describeGoogleConnectStatus,
  getGoogleConnectionRow,
  googleConnectionSummary,
  markGoogleReconnectNeeded,
  requireGoogleConnectionRow,
  saveGoogleConnection,
  unsealGoogleToken,
  updateGoogleConnectionTokens,
} from "./store";

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export const getGoogleAccessToken = async (
  env: Env,
  accountId: string,
): Promise<string> => {
  const row = await requireGoogleConnectionRow(env, accountId);
  if (row.token_expires_at > Date.now() + 60_000) {
    return unsealGoogleToken(env, accountId, row.access_token_enc);
  }
  const config = googleConnectConfig(env);
  if (!config) {
    throw new ShellServiceError(
      "Google Workspace connector is not configured on this server.",
      409,
    );
  }
  const refreshToken = await unsealGoogleToken(
    env,
    accountId,
    row.refresh_token_enc,
  );
  try {
    const tokens = await refreshGoogleToken(config, refreshToken);
    await updateGoogleConnectionTokens(env, accountId, {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      ...(tokens.scopes.length > 0 ? { scopes: tokens.scopes } : {}),
    });
    return tokens.accessToken;
  } catch (error) {
    const message = errorMessage(error, "Token refresh failed");
    if (
      error instanceof GoogleOAuthError &&
      (error.status === 400 || error.status === 401)
    ) {
      await markGoogleReconnectNeeded(env, accountId, message);
    }
    throw new ShellServiceError(
      `Google token refresh failed: ${message}. Reconnect Google in Library → Connectors.`,
      409,
    );
  }
};

export const createGoogleAccountToolContext = (
  env: Env,
  accountId: string,
): IGoogleToolContext => ({
  accountId,
  getAccessToken: () => getGoogleAccessToken(env, accountId),
  calendarStore: createD1GoogleCalendarStore(env.DB),
  describeConnection: () => googleConnectionSummary(env, accountId),
});

export const getGoogleConnectStatusForWorkspace = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
): Promise<IGoogleConnectStatus> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  return describeGoogleConnectStatus(env, access.workspace.account_id);
};

const resolveRefreshToken = async (
  env: Env,
  accountId: string,
  candidate: string | null,
) => {
  if (candidate) return candidate;
  const existing = await getGoogleConnectionRow(env.DB, accountId);
  if (!existing) return null;
  return unsealGoogleToken(env, accountId, existing.refresh_token_enc);
};

const exchangeAndVerify = async (config: IGoogleOAuthConfig, code: string) => {
  let tokens;
  try {
    tokens = await exchangeGoogleCode(config, code);
  } catch (error) {
    throw new ShellServiceError(
      `Google authorization failed: ${errorMessage(error, "token exchange failed")}`,
      400,
    );
  }
  try {
    const profile = await fetchGoogleUserInfo(tokens.accessToken);
    return { tokens, profile };
  } catch (error) {
    throw new ShellServiceError(
      `Could not verify Google account: ${errorMessage(error, "profile lookup failed")}`,
      400,
    );
  }
};

export const completeGoogleConnect = async (
  env: Env,
  input: {
    actor: IMcpActor;
    accountId: string;
    workspaceId: string;
    code: string;
  },
): Promise<IGoogleConnectStatus> => {
  const config = googleConnectConfig(env);
  if (!config) {
    throw new ShellServiceError(
      "Google Workspace connector is not configured on this server.",
      409,
    );
  }
  const { tokens, profile } = await exchangeAndVerify(config, input.code);
  const refreshToken = await resolveRefreshToken(
    env,
    input.accountId,
    tokens.refreshToken,
  );
  if (!refreshToken) {
    throw new ShellServiceError(
      "Google did not return a refresh token. Remove this app's access in the Google Account and connect again.",
      409,
    );
  }
  await saveGoogleConnection(env, {
    accountId: input.accountId,
    connectedByUserId: input.actor.id,
    providerAccountId: profile.id,
    googleEmail: profile.email,
    accessToken: tokens.accessToken,
    refreshToken,
    expiresAt: tokens.expiresAt,
    scopes: tokens.scopes,
  });
  await writeAudit(env, input.actor, {
    accountId: input.accountId,
    workspaceId: input.workspaceId,
    kind: "google.connected",
    data: { googleEmail: profile.email, scopes: tokens.scopes },
  });
  return describeGoogleConnectStatus(env, input.accountId);
};

const revokeStoredToken = async (
  env: Env,
  accountId: string,
  sealedRefresh: string,
  sealedAccess: string,
) => {
  try {
    const token =
      (await unsealGoogleToken(env, accountId, sealedRefresh).catch(
        () => null,
      )) ?? (await unsealGoogleToken(env, accountId, sealedAccess));
    await revokeGoogleToken(token);
  } catch {
    // Best-effort revoke; local disconnect still succeeds.
  }
};

export const disconnectGoogleConnect = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
): Promise<IGoogleConnectStatus> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const accountId = access.workspace.account_id;
  const row = await getGoogleConnectionRow(env.DB, accountId);
  if (row) {
    await revokeStoredToken(
      env,
      accountId,
      row.refresh_token_enc,
      row.access_token_enc,
    );
    await deleteGoogleConnection(env, accountId);
    await writeAudit(env, actor, {
      accountId,
      workspaceId,
      kind: "google.disconnected",
      data: { googleEmail: row.google_email },
    });
  }
  return describeGoogleConnectStatus(env, accountId);
};
