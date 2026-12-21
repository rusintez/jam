import { MICROSOFT_REQUESTED_SCOPES } from "./microsoft-scopes";
import { firstText, orDefault } from "./values";

export const MICROSOFT_CONNECT_CALLBACK_PATH =
  "/api/shell/connect/microsoft/callback";
export const MICROSOFT_GRAPH_ME_ENDPOINT =
  "https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName";

export type IMicrosoftOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  tenant?: string;
};

export type IMicrosoftTokenSet = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  scopes: string[];
  tokenType: string;
};

export type IMicrosoftUserInfo = {
  id: string;
  email: string;
  name: string | null;
};

type FetchLike = typeof fetch;

export class MicrosoftOAuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "oauth_error") {
    super(message);
    this.name = "MicrosoftOAuthError";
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

const tenantOf = (tenant?: string) => tenant?.trim() || "common";

export const microsoftOAuthEndpoint = (
  config: Pick<IMicrosoftOAuthConfig, "tenant">,
  suffix: string,
) =>
  `https://login.microsoftonline.com/${encodeURIComponent(
    tenantOf(config.tenant),
  )}/oauth2/v2.0/${suffix}`;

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

const responseJson = async <T>(response: Response) =>
  (await response.json().catch(() => null)) as T | null;

const tokenError = (data: ITokenResponseBody | null, status: number) =>
  new MicrosoftOAuthError(
    firstText(data?.error_description, data?.error) ??
      "Microsoft token request failed",
    status || 400,
    firstText(data?.error) ?? "token_request_failed",
  );

const parseTokenResponse = async (
  response: Response,
): Promise<IMicrosoftTokenSet> => {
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

export const buildMicrosoftAuthUrl = (
  config: Pick<IMicrosoftOAuthConfig, "clientId" | "redirectUri" | "tenant">,
  options: { state: string; scopes?: readonly string[] },
) => {
  const url = new URL(microsoftOAuthEndpoint(config, "authorize"));
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("response_mode", "query");
  url.searchParams.set(
    "scope",
    (options.scopes ?? MICROSOFT_REQUESTED_SCOPES).join(" "),
  );
  url.searchParams.set("state", options.state);
  url.searchParams.set("prompt", "consent");
  return url.toString();
};

export const exchangeMicrosoftCode = async (
  config: IMicrosoftOAuthConfig,
  code: string,
  fetchImpl: FetchLike = fetch,
) => {
  const response = await postForm(
    microsoftOAuthEndpoint(config, "token"),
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

export const refreshMicrosoftToken = async (
  config: Pick<IMicrosoftOAuthConfig, "clientId" | "clientSecret" | "tenant">,
  refreshToken: string,
  fetchImpl: FetchLike = fetch,
) => {
  const response = await postForm(
    microsoftOAuthEndpoint(config, "token"),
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

type IGraphMeBody = {
  id?: string;
  displayName?: string;
  mail?: string | null;
  userPrincipalName?: string | null;
};

const verifiedMicrosoftUser = (
  ok: boolean,
  data: IGraphMeBody | null,
): IMicrosoftUserInfo | null => {
  if (!ok) return null;
  if (!data?.id) return null;
  const email = firstText(data.mail, data.userPrincipalName);
  if (!email) return null;
  return {
    id: data.id,
    email: email.toLowerCase(),
    name: orDefault(data.displayName, null),
  };
};

export const fetchMicrosoftUserInfo = async (
  accessToken: string,
  fetchImpl: FetchLike = fetch,
): Promise<IMicrosoftUserInfo> => {
  const response = await fetchImpl(MICROSOFT_GRAPH_ME_ENDPOINT, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const data = await responseJson<IGraphMeBody>(response);
  const user = verifiedMicrosoftUser(response.ok, data);
  if (!user) {
    throw new MicrosoftOAuthError(
      "Could not verify the connected Microsoft account",
      response.status || 400,
      "invalid_profile",
    );
  }
  return user;
};
