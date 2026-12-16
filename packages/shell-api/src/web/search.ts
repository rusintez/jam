import {
  createAIWebSearch,
  WebSearchError,
  type WebSearchCallOptions,
  type WebSearchRequest,
  type WebSearchResponse,
  type WebSearchSource,
} from "agents/websearch";

type IMwmblItem = {
  url?: string;
  title?: Array<{ value?: string }>;
  extract?: Array<{ value?: string }>;
};

const textOf = (parts: Array<{ value?: string }> | undefined) =>
  (parts ?? [])
    .map(part => part.value ?? "")
    .join("")
    .replace(/\s+/g, " ")
    .trim();

export const parseMwmblResults = (data: unknown, limit = 5) => {
  if (!Array.isArray(data)) return [];
  return (data as IMwmblItem[])
    .slice(0, Math.min(Math.max(limit, 1), 10))
    .map(item => ({
      url: String(item.url ?? "").trim(),
      title: textOf(item.title) || String(item.url ?? "").trim(),
      description: textOf(item.extract) || undefined,
    }))
    .filter(item => item.url.startsWith("http"));
};

const fallbackSearch = async (
  request: WebSearchRequest,
  options?: WebSearchCallOptions,
): Promise<WebSearchResponse> => {
  const started = Date.now();
  const response = await fetch(
    `https://api.mwmbl.org/api/v1/search/?s=${encodeURIComponent(request.query)}`,
    {
      headers: { Accept: "application/json" },
      signal: options?.signal,
    },
  );
  if (!response.ok) {
    throw new WebSearchError("Web search is unavailable", {
      status: response.status,
      code: "web_search_unavailable",
      retryable: true,
    });
  }
  const data = (await response.json().catch(() => [])) as unknown;
  return {
    items: parseMwmblResults(data, request.limit ?? 5),
    metadata: {
      query: request.query,
      requestId: `search-${started}`,
      latencyMs: Date.now() - started,
    },
  };
};

const shouldFallback = (error: unknown) =>
  error instanceof WebSearchError &&
  [
    "web_search_byok_not_configured",
    "web_search_payment_required",
    "web_search_gateway_not_configured",
    "web_search_unsupported_runtime",
    "web_search_unavailable",
  ].includes(error.code);

export const createShellWebSearchSource = (binding: Ai): WebSearchSource => {
  const native = createAIWebSearch({ binding, provider: "ceramic" });
  return {
    async search(request, options) {
      try {
        return await native.search(request, options);
      } catch (error) {
        if (shouldFallback(error)) return fallbackSearch(request, options);
        throw error;
      }
    },
  };
};
