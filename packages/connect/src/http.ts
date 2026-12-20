import { orDefault } from "./values";

export type IGoogleApiOptions = {
  accessToken: string;
  fetchImpl?: typeof fetch;
};

export class GoogleApiError extends Error {
  readonly status: number;
  readonly reason: string | null;

  constructor(message: string, status: number, reason: string | null = null) {
    super(message);
    this.name = "GoogleApiError";
    this.status = status;
    this.reason = reason;
  }
}

type IGoogleErrorBody = {
  error?: {
    message?: string;
    status?: string;
    errors?: Array<{ reason?: string }>;
  };
};

const firstError = (body: IGoogleErrorBody | null) => {
  const error = body?.error;
  return { error, first: error?.errors?.[0] };
};

const errorDetails = (body: IGoogleErrorBody | null) => {
  const { error, first } = firstError(body);
  return {
    message: error?.message,
    reason: orDefault(first?.reason, error?.status ?? null),
  };
};

const apiError = async (response: Response) => {
  const body = (await response
    .json()
    .catch(() => null)) as IGoogleErrorBody | null;
  const details = errorDetails(body);
  const message =
    details.message ?? `Google API request failed (${response.status})`;
  return new GoogleApiError(message, response.status, details.reason);
};

export const googleUrl = (
  origin: string,
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
) => {
  const url = new URL(path, origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
};

export const googleFetch = async (
  options: IGoogleApiOptions,
  input: { url: string; init?: RequestInit },
) => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers = new Headers(input.init?.headers);
  headers.set("authorization", `Bearer ${options.accessToken}`);
  if (input.init?.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetchImpl(input.url, {
    ...input.init,
    headers,
  });
  if (!response.ok) throw await apiError(response);
  return response;
};

export const googleJson = async <T>(
  options: IGoogleApiOptions,
  method: string,
  url: string,
  body?: unknown,
) => {
  const response = await googleFetch(options, {
    url,
    init: {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  });
  if (response.status === 204) return undefined as T;
  return (await response.json().catch(() => null)) as T;
};

export const googleText = async (options: IGoogleApiOptions, url: string) => {
  const response = await googleFetch(options, { url, init: { method: "GET" } });
  return response.text();
};

export const withGoogleToken = async <T>(
  ctx: { getAccessToken: () => Promise<string>; fetchImpl?: typeof fetch },
  run: (options: IGoogleApiOptions) => Promise<T>,
) =>
  run({
    accessToken: await ctx.getAccessToken(),
    fetchImpl: ctx.fetchImpl,
  });
