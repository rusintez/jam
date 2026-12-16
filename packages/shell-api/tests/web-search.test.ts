import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import { WebSearchError } from "agents/websearch";
import {
  createShellWebSearchSource,
  parseMwmblResults,
} from "../src/web/search";

const results = [
  {
    url: "https://developers.cloudflare.com/durable-objects/",
    title: [{ value: "Cloudflare" }, { value: " Durable Objects docs" }],
    extract: [{ value: "A Durable Object is a special kind of Worker." }],
  },
  {
    url: "https://blog.cloudflare.com/durable-objects/",
    title: [{ value: "Durable Objects" }],
    extract: [],
  },
  { url: "not-a-url", title: [{ value: "Drop" }] },
];

const unavailableBinding = {
  websearch: vi.fn(async () => {
    throw new WebSearchError("not configured", {
      status: 403,
      code: "web_search_byok_not_configured",
    });
  }),
};

describe("web search result parsing", () => {
  it("parses titles, URLs, descriptions, and limits", () => {
    assert.deepEqual(parseMwmblResults(results, 5), [
      {
        url: "https://developers.cloudflare.com/durable-objects/",
        title: "Cloudflare Durable Objects docs",
        description: "A Durable Object is a special kind of Worker.",
      },
      {
        url: "https://blog.cloudflare.com/durable-objects/",
        title: "Durable Objects",
        description: undefined,
      },
    ]);
    assert.equal(parseMwmblResults(results, 1).length, 1);
    assert.deepEqual(parseMwmblResults({ nope: true }, 5), []);
  });
});

describe("web search fallback source", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("falls back to the open index when native search is not configured", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(results), { status: 200 })),
    );
    const source = createShellWebSearchSource(unavailableBinding as never);
    const result = await source.search({ query: "durable objects", limit: 2 });
    assert.equal(result.items.length, 2);
    assert.equal(result.items[0]?.title, "Cloudflare Durable Objects docs");
  });

  it("throws a search error when both search paths fail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 503 })),
    );
    const source = createShellWebSearchSource(unavailableBinding as never);
    await assert.rejects(
      () => source.search({ query: "test", limit: 2 }),
      /Web search is unavailable/,
    );
  });
});
