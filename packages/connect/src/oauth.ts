import { GOOGLE_REQUESTED_SCOPES } from "./scopes";
import { firstText, orDefault } from "./values";

export const GOOGLE_CONNECT_CALLBACK_PATH =
  "/api/shell/connect/google/callback";
export const GOOGLE_AUTH_ENDPOINT =
  "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
export const GOOGLE_REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke";
export const GOOGLE_USERINFO_ENDPOINT =
  "https://openidconnect.googleapis.com/v1/userinfo";

export type IGoogleOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type IGoogleTokenSet = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  scopes: string[];
  tokenType: string;
};

export type IGoogleUserInfo = {
  id: string;
  email: string;
  name: string | null;
  picture: string | null;
};

type FetchLike = typeof fetch;

export class GoogleOAuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "oauth_error") {
    super(message);
    this.name = "GoogleOAuthError";
    this.status = status;
    this.code = code;
  }
}

type ITokenResponseBody = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
};

const postForm = (
  url: string,
  params: Record<string, string>,
  fetchImpl: FetchLike,
) =>
  fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });

const tokenError = (data: ITokenResponseBody | null, status: number) =>
  new GoogleOAuthError(
    firstText(data?.error_description, data?.error) ??
      "Google token request failed",
    status || 400,
    firstText(data?.error) ?? "token_request_failed",
  );

const responseJson = async <T>(response: Response) =>
  (await response.json().catch(() => null)) as T | null;

const parseTokenResponse = async (
  response: Response,
): Promise<IGoogleTokenSet> => {
  const data = await responseJson<ITokenResponseBody>(response);
  if (!response.ok) throw tokenError(data, response.status);
  const accessToken = data?.access_token;
  if (!accessToken) throw tokenError(data, response.status);
  return {
    accessToken,
    refreshToken: orDefault(data?.refresh_token, null),
    expiresAt: Date.now() + orDefault(data?.expires_in, 3600) * 1000,
    scopes: orDefault(data?.scope, "").split(/\s+/).filter(Boolean),
    tokenType: orDefault(data?.token_type, "Bearer"),
  };
};

export const buildGoogleAuthUrl = (
  config: Pick<IGoogleOAuthConfig, "clientId" | "redirectUri">,
  options: {
    state: string;
    scopes?: readonly string[];
    includeGrantedScopes?: boolean;
  },
) => {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set(
    "scope",
    (options.scopes ?? GOOGLE_REQUESTED_SCOPES).join(" "),
  );
  url.searchParams.set("state", options.state);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  if (options.includeGrantedScopes) {
    url.searchParams.set("include_granted_scopes", "true");
  }
  return url.toString();
};

export const exchangeGoogleCode = async (
  config: IGoogleOAuthConfig,
  code: string,
  fetchImpl: FetchLike = fetch,
) => {
  const response = await postForm(
    GOOGLE_TOKEN_ENDPOINT,
    {
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    },
    fetchImpl,
  );
  return parseTokenResponse(response);
};

export const refreshGoogleToken = async (
  config: Pick<IGoogleOAuthConfig, "clientId" | "clientSecret">,
  refreshToken: string,
  fetchImpl: FetchLike = fetch,
) => {
  const response = await postForm(
    GOOGLE_TOKEN_ENDPOINT,
    {
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    },
    fetchImpl,
  );
  return parseTokenResponse(response);
};

export const revokeGoogleToken = async (
  token: string,
  fetchImpl: FetchLike = fetch,
) => {
  try {
    const response = await postForm(
      GOOGLE_REVOKE_ENDPOINT,
      { token },
      fetchImpl,
    );
    return response.ok;
  } catch {
    return false;
  }
};

type IUserInfoBody = {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

const verifiedEmail = (data: IUserInfoBody | null) => {
  if (data?.email_verified !== true) return null;
  if (!data.sub || !data.email) return null;
  return { id: data.sub, email: data.email.toLowerCase() };
};

const requestUserInfo = async (accessToken: string, fetchImpl: FetchLike) => {
  const response = await fetchImpl(GOOGLE_USERINFO_ENDPOINT, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  return {
    ok: response.ok,
    status: response.status,
    data: await responseJson<IUserInfoBody>(response),
  };
};

export const fetchGoogleUserInfo = async (
  accessToken: string,
  fetchImpl: FetchLike = fetch,
): Promise<IGoogleUserInfo> => {
  const { ok, status, data } = await requestUserInfo(accessToken, fetchImpl);
  const verified = verifiedEmail(data);
  if (!ok || !verified) {
    throw new GoogleOAuthError(
      "Could not verify the connected Google account",
      status || 400,
      "invalid_profile",
    );
  }
  return {
    ...verified,
    name: orDefault(data?.name, null),
    picture: orDefault(data?.picture, null),
  };
};
