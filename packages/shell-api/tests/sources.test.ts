import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { EntryRecord } from "@earendil-works/pi-durable";
import { zToolPart } from "../src/contracts";
import { partsFrom, sourcesFromDetails } from "../src/thread/pi-parts";

const searchDetails = {
  ok: true,
  output: {
    query: "breezy",
    items: [
      {
        title: " Breezy Docs ",
        url: "https://docs.example.com/guide#intro",
        description: "  A   compact\n description ",
        lastModifiedDate: "2026-12-01",
      },
      { title: "Duplicate", url: "https://docs.example.com/guide#intro" },
      { title: "Bad URL", url: "javascript:alert(1)" },
    ],
  },
};

const toolEntries = () =>
  [
    {
      id: 1,
      conversationId: "c1",
      kind: "pi",
      model: [
        {
          role: "assistant",
          content: [
            {
              type: "toolCall",
              id: "call-1",
              name: "web_search",
              arguments: { query: "breezy" },
            },
          ],
        },
      ],
    },
    {
      id: 2,
      conversationId: "c1",
      kind: "pi",
      model: [
        {
          role: "toolResult",
          toolCallId: "call-1",
          toolName: "web_search",
          content: [{ type: "text", text: "1. Breezy Docs" }],
          details: searchDetails,
          isError: false,
          timestamp: 2,
        },
      ],
    },
  ] as unknown as EntryRecord[];

describe("web tool source extraction", () => {
  it("normalizes web_search results and drops invalid or duplicate URLs", () => {
    assert.deepEqual(sourcesFromDetails("web_search", searchDetails), [
      {
        url: "https://docs.example.com/guide#intro",
        title: "Breezy Docs",
        snippet: "A compact description",
        publishedAt: "2026-12-01",
      },
    ]);
  });

  it("extracts web_fetch source without untrusted wrapper text", () => {
    assert.deepEqual(
      sourcesFromDetails("web_fetch", {
        ok: true,
        output: {
          url: "https://example.com/page",
          title: "Example page",
          content:
            "<untrusted_web_content>Hello   world</untrusted_web_content>",
        },
      }),
      [
        {
          url: "https://example.com/page",
          title: "Example page",
          snippet: "Hello world",
        },
      ],
    );
  });

  it("returns no sources for failed, malformed, or unsupported results", () => {
    assert.deepEqual(sourcesFromDetails("web_search", { ok: false }), []);
    assert.deepEqual(sourcesFromDetails("web_fetch", { ok: true }), []);
    assert.deepEqual(
      sourcesFromDetails("web_fetch", {
        ok: true,
        output: { url: "ftp://example.com" },
      }),
      [],
    );
    assert.deepEqual(sourcesFromDetails("sandbox_exec", searchDetails), []);
  });
});

describe("tool part sources", () => {
  it("attaches structured sources to the persisted tool part", () => {
    const parts = partsFrom(toolEntries(), undefined, 0 as never);
    const part = parts[0];
    assert.equal(part?.type, "tool");
    if (part?.type !== "tool") return;
    assert.equal(part.status, "done");
    assert.equal(part.output, "1. Breezy Docs");
    assert.deepEqual(part.sources, [
      {
        url: "https://docs.example.com/guide#intro",
        title: "Breezy Docs",
        snippet: "A compact description",
        publishedAt: "2026-12-01",
      },
    ]);
    assert.equal(zToolPart.safeParse(part).success, true);
  });
});

describe("tool part sources without citations", () => {
  it("omits sources when the result has none", () => {
    const parts = partsFrom(
      [
        {
          id: 1,
          model: [
            {
              role: "assistant",
              content: [
                {
                  type: "toolCall",
                  id: "c2",
                  name: "sandbox_exec",
                  arguments: { command: "ls" },
                },
              ],
            },
          ],
        },
        {
          id: 2,
          model: [
            {
              role: "toolResult",
              toolCallId: "c2",
              toolName: "sandbox_exec",
              content: [{ type: "text", text: "file.txt" }],
              details: { ok: true },
              isError: false,
              timestamp: 2,
            },
          ],
        },
      ] as unknown as EntryRecord[],
      undefined,
      0 as never,
    );
    const part = parts[0];
    assert.equal(part?.type === "tool" && part.sources, undefined);
  });
});
