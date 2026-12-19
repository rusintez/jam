import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IMessagePart } from "@uikit/shell-api/contracts";
import {
  collectMessageSources,
  normalizeSourceUrl,
  sourceHostname,
  sourcesByUrl,
} from "../src/shell/engine/sources";
import { applyRunEvent } from "../src/shell/engine/runs";

const toolPart = (
  sources?: Extract<IMessagePart, { type: "tool" }>["sources"],
): IMessagePart => ({
  type: "tool",
  callId: "c1",
  name: "web_search",
  status: "done",
  sources,
});

describe("message source aggregation", () => {
  it("collects sources from all tool parts in order without duplicates", () => {
    const parts = [
      toolPart([
        { url: "https://example.com/", title: "Example" },
        { url: "https://docs.example.com/a", title: "A" },
      ]),
      { type: "markdown", markdown: "done" } as IMessagePart,
      toolPart([
        { url: "https://example.com", title: "Duplicate" },
        { url: "https://docs.example.com/a/", title: "A again" },
      ]),
    ];
    const sources = collectMessageSources(parts);
    assert.deepEqual(
      sources.map(source => [source.url, source.title]),
      [
        ["https://example.com/", "Example"],
        ["https://docs.example.com/a", "A"],
      ],
    );
    const map = sourcesByUrl(sources);
    assert.equal(map.get("https://example.com")?.title, "Example");
    assert.equal(map.get("https://docs.example.com/a")?.title, "A");
  });

  it("normalizes URL matching and exposes safe hostnames", () => {
    assert.equal(
      normalizeSourceUrl("https://example.com/path/#frag"),
      "https://example.com/path",
    );
    assert.equal(
      sourceHostname("https://docs.example.com/path"),
      "docs.example.com",
    );
    assert.equal(sourceHostname("not a url"), "source");
  });
});

describe("tool part sources contract integration", () => {
  it("keeps sources when a tool run event updates the part", () => {
    const started = applyRunEvent(
      [],
      {
        seq: 1,
        type: "run.started",
        runId: "r1",
        requestId: null,
        startedAt: 1,
      },
      "t1",
    );
    const runs = applyRunEvent(
      started,
      {
        seq: 2,
        type: "run.tool",
        runId: "r1",
        part: {
          type: "tool",
          callId: "c1",
          name: "web_search",
          status: "done",
          output: "result",
          sources: [{ url: "https://example.com", title: "Example" }],
        },
      },
      "t1",
    );
    const part = runs[0]?.parts[0];
    assert.equal(
      part?.type === "tool" ? part.sources?.[0]?.title : null,
      "Example",
    );
  });
});
