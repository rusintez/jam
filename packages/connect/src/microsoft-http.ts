import { firstText, orDefault } from "./values";

export const MICROSOFT_GRAPH_ORIGIN = "https://graph.microsoft.com/v1.0";

export type IMicrosoftApiOptions = {
  accessToken: string;
  fetchImpl?: typeof fetch;
};

export class MicrosoftApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "MicrosoftApiError";
    this.status = status;
    this.code = code;
  }
}

type IGraphErrorBody = {
  error?:
    | string
    | {
        code?: string;
        message?: string;
      };
  error_description?: string;
};

const graphErrorParts = (body: IGraphErrorBody | null) => {
  const error = typeof body?.error === "object" ? body.error : undefined;
  const stringError = typeof body?.error === "string" ? body.error : null;
  return {
    message: firstText(error?.message, body?.error_description, stringError),
    code: firstText(error?.code),
  };
};

const graphError = async (response: Response) => {
  const body = (await response
    .json()
    .catch(() => null)) as IGraphErrorBody | null;
  const parts = graphErrorParts(body);
  return new MicrosoftApiError(
    parts.message ?? `Microsoft Graph request failed (${response.status})`,
    response.status,
    parts.code,
  );
};

export const microsoftGraphUrl = (
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
) => {
  const url = path.startsWith("https://")
    ? new URL(path)
    : new URL(path, MICROSOFT_GRAPH_ORIGIN);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
};

const microsoftFetch = async (
  options: IMicrosoftApiOptions,
  url: string,
  init?: RequestInit,
) => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers = new Headers(init?.headers);
  headers.set("authorization", `Bearer ${options.accessToken}`);
  if (typeof init?.body === "string" && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetchImpl(url, { ...init, headers });
  if (!response.ok) throw await graphError(response);
  return response;
};

export const microsoftJson = async <T>(
  options: IMicrosoftApiOptions,
  method: string,
  path: string,
  body?: unknown,
) => {
  const response = await microsoftFetch(options, microsoftGraphUrl(path), {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 202 || response.status === 204) {
    return undefined as T;
  }
  return (await response.json().catch(() => null)) as T;
};

export const microsoftUpload = async <T>(
  options: IMicrosoftApiOptions,
  path: string,
  bytes: Uint8Array,
  contentType: string,
) => {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const response = await microsoftFetch(options, microsoftGraphUrl(path), {
    method: "PUT",
    headers: { "content-type": contentType },
    body: new Blob([buffer]),
  });
  return (await response.json().catch(() => null)) as T;
};

export const microsoftBytes = async (
  options: IMicrosoftApiOptions,
  path: string,
) => {
  const response = await microsoftFetch(options, microsoftGraphUrl(path), {
    method: "GET",
  });
  return {
    bytes: new Uint8Array(await response.arrayBuffer()),
    contentType: orDefault(
      response.headers.get("content-type"),
      "application/octet-stream",
    ),
  };
};

export const withMicrosoftToken = async <T>(
  ctx: { getAccessToken: () => Promise<string>; fetchImpl?: typeof fetch },
  run: (options: IMicrosoftApiOptions) => Promise<T>,
) =>
  run({
    accessToken: await ctx.getAccessToken(),
    fetchImpl: ctx.fetchImpl,
  });
