import {
  createAIWebSearch,
  WebSearchError,
  type WebSearchRequest,
  type WebSearchResponse,
  type WebSearchSource,
} from "agents/websearch";

const decode = (value: string) =>
  value
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#(?:39|x27);/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

const tag = (item: string, name: string) => {
  const match = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "i").exec(item);
  return decode((match?.[1] ?? "").replace(/^<!\[CDATA\[|\]\]>$/g, ""));
};

const fallbackSearch = async (
  request: WebSearchRequest,
): Promise<WebSearchResponse> => {
  const started = Date.now();
  const response = await fetch(
    `https://www.bing.com/search?q=${encodeURIComponent(request.query)}&format=rss`,
    {
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml",
        "User-Agent": "Mozilla/5.0 (compatible; uikit-board-research/1.0)",
      },
    },
  );
  if (!response.ok) {
    throw new WebSearchError("Fallback search unavailable", {
      status: response.status,
      code: "web_search_unavailable",
      retryable: true,
    });
  }
  const xml = await response.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)]
    .slice(0, Math.min(request.limit ?? 5, 10))
    .map(match => ({
      url: tag(match[1], "link"),
      title: tag(match[1], "title") || tag(match[1], "link"),
      description: tag(match[1], "description") || undefined,
    }))
    .filter(item => item.url);
  return {
    items,
    metadata: {
      query: request.query,
      requestId: `bing-${started}`,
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

export const createWebSearchSource = (binding: Ai): WebSearchSource => {
  const native = createAIWebSearch({ binding, provider: "ceramic" });
  return {
    async search(request, options) {
      try {
        return await native.search(request, options);
      } catch (error) {
        if (shouldFallback(error)) return fallbackSearch(request);
        throw error;
      }
    },
  };
};
