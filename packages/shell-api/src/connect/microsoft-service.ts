import {
  exchangeMicrosoftCode,
  fetchMicrosoftUserInfo,
  MicrosoftOAuthError,
  refreshMicrosoftToken,
  type IMicrosoftOAuthConfig,
  type IMicrosoftToolContext,
} from "@uikit/connect";
import type { IMicrosoftConnectStatus } from "../contracts";
import type { Env } from "../env";
import {
  ensurePrincipal,
  requireWorkspace,
  ShellServiceError,
  writeAudit,
  type IMcpActor,
} from "../mcp/service/core";
import { microsoftConnectConfig } from "./config";
import {
  deleteMicrosoftConnection,
  describeMicrosoftConnectStatus,
  getMicrosoftConnectionRow,
  markMicrosoftReconnectNeeded,
  microsoftConnectionSummary,
  requireMicrosoftConnectionRow,
  saveMicrosoftConnection,
  unsealMicrosoftToken,
  updateMicrosoftConnectionTokens,
} from "./microsoft-store";

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export const getMicrosoftAccessToken = async (
  env: Env,
  accountId: string,
): Promise<string> => {
  const row = await requireMicrosoftConnectionRow(env, accountId);
  if (row.token_expires_at > Date.now() + 60_000) {
    return unsealMicrosoftToken(env, accountId, row.access_token_enc);
  }
  const config = microsoftConnectConfig(env);
  if (!config) {
    throw new ShellServiceError(
      "Microsoft 365 connector is not configured on this server.",
      409,
    );
  }
  const refreshToken = await unsealMicrosoftToken(
    env,
    accountId,
    row.refresh_token_enc,
  );
  try {
    const tokens = await refreshMicrosoftToken(config, refreshToken);
    await updateMicrosoftConnectionTokens(env, accountId, {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      ...(tokens.scopes.length > 0 ? { scopes: tokens.scopes } : {}),
    });
    return tokens.accessToken;
  } catch (error) {
    const message = errorMessage(error, "Token refresh failed");
    if (
      error instanceof MicrosoftOAuthError &&
      (error.status === 400 || error.status === 401)
    ) {
      await markMicrosoftReconnectNeeded(env, accountId, message);
    }
    throw new ShellServiceError(
      `Microsoft token refresh failed: ${message}. Reconnect Microsoft 365 in Library → Connectors.`,
      409,
    );
  }
};

export const createMicrosoftAccountToolContext = (
  env: Env,
  accountId: string,
): IMicrosoftToolContext => ({
  accountId,
  getAccessToken: () => getMicrosoftAccessToken(env, accountId),
  describeConnection: () => microsoftConnectionSummary(env, accountId),
});

export const getMicrosoftConnectStatusForWorkspace = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
): Promise<IMicrosoftConnectStatus> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  return describeMicrosoftConnectStatus(env, access.workspace.account_id);
};

const resolveRefreshToken = async (
  env: Env,
  accountId: string,
  candidate: string | null,
) => {
  if (candidate) return candidate;
  const existing = await getMicrosoftConnectionRow(env.DB, accountId);
  if (!existing) return null;
  return unsealMicrosoftToken(env, accountId, existing.refresh_token_enc);
};

const exchangeAndVerify = async (
  config: IMicrosoftOAuthConfig,
  code: string,
) => {
  let tokens;
  try {
    tokens = await exchangeMicrosoftCode(config, code);
  } catch (error) {
    throw new ShellServiceError(
      `Microsoft authorization failed: ${errorMessage(error, "token exchange failed")}`,
      400,
    );
  }
  try {
    const profile = await fetchMicrosoftUserInfo(tokens.accessToken);
    return { tokens, profile };
  } catch (error) {
    throw new ShellServiceError(
      `Could not verify Microsoft account: ${errorMessage(error, "profile lookup failed")}`,
      400,
    );
  }
};

export const completeMicrosoftConnect = async (
  env: Env,
  input: {
    actor: IMcpActor;
    accountId: string;
    workspaceId: string;
    code: string;
  },
): Promise<IMicrosoftConnectStatus> => {
  const config = microsoftConnectConfig(env);
  if (!config) {
    throw new ShellServiceError(
      "Microsoft 365 connector is not configured on this server.",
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
      "Microsoft did not return a refresh token. Remove this app's access in your Microsoft account and connect again.",
      409,
    );
  }
  await saveMicrosoftConnection(env, {
    accountId: input.accountId,
    connectedByUserId: input.actor.id,
    providerAccountId: profile.id,
    microsoftEmail: profile.email,
    accessToken: tokens.accessToken,
    refreshToken,
    expiresAt: tokens.expiresAt,
    scopes: tokens.scopes,
  });
  await writeAudit(env, input.actor, {
    accountId: input.accountId,
    workspaceId: input.workspaceId,
    kind: "microsoft.connected",
    data: { microsoftEmail: profile.email, scopes: tokens.scopes },
  });
  return describeMicrosoftConnectStatus(env, input.accountId);
};

export const disconnectMicrosoftConnect = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
): Promise<IMicrosoftConnectStatus> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const accountId = access.workspace.account_id;
  const row = await getMicrosoftConnectionRow(env.DB, accountId);
  if (row) {
    await deleteMicrosoftConnection(env, accountId);
    await writeAudit(env, actor, {
      accountId,
      workspaceId,
      kind: "microsoft.disconnected",
      data: { microsoftEmail: row.microsoft_email },
    });
  }
  return describeMicrosoftConnectStatus(env, accountId);
};
