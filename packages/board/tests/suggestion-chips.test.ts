import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { latestSuggestionChips } from "../src/board/suggestion-chips";

const messages = [
  { id: "u1", role: "user" as const },
  {
    id: "a1",
    role: "assistant" as const,
    suggestions: ["Initial one", "Initial two"],
  },
  { id: "u2", role: "user" as const },
  {
    id: "a2",
    role: "assistant" as const,
    suggestions: ["Latest one", "Latest two"],
  },
];

describe("suggestion chips", () => {
  it("ignores malformed stored suggestions and event data", () => {
    assert.deepEqual(
      latestSuggestionChips(
        [
          {
            id: "a",
            role: "assistant",
            suggestions: "bad" as unknown as string[],
          },
        ],
        [{ kind: "suggestions", data: null }],
      ),
      [],
    );
  });

  it("uses the latest assistant message", () => {
    assert.deepEqual(latestSuggestionChips(messages, []), [
      "Latest one",
      "Latest two",
    ]);
  });

  it("overrides with a matching background event", () => {
    assert.deepEqual(
      latestSuggestionChips(messages, [
        {
          kind: "suggestions",
          data: { messageId: "a2", suggestions: ["Fresh one", "Fresh two"] },
        },
      ]),
      ["Fresh one", "Fresh two"],
    );
  });
});

describe("suggestion chip updates", () => {
  it("uses the newest matching update", () => {
    assert.deepEqual(
      latestSuggestionChips(messages, [
        {
          kind: "suggestions",
          data: { messageId: "a2", suggestions: ["Old update"] },
        },
        {
          kind: "suggestions",
          data: { messageId: "a2", suggestions: ["Newest update"] },
        },
      ]),
      ["Newest update"],
    );
  });

  it("ignores updates for older assistant messages", () => {
    assert.deepEqual(
      latestSuggestionChips(messages, [
        {
          kind: "suggestions",
          data: { messageId: "a1", suggestions: ["Stale"] },
        },
      ]),
      ["Latest one", "Latest two"],
    );
  });

  it("handles malformed events and no assistant messages", () => {
    assert.deepEqual(
      latestSuggestionChips(messages, [
        { kind: "suggestions", data: { messageId: "a2" } },
      ]),
      ["Latest one", "Latest two"],
    );
    assert.deepEqual(latestSuggestionChips([], []), []);
  });
});
