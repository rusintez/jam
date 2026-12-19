import assert from "node:assert/strict";
import { it } from "vitest";
import { parseSuggestion } from "../src/onboarding/assist";

const input = { mode: "followup" as const, profile: { goal: "Write a brief" } };
const prompt = {
  field: "audience",
  question: "Who will read this brief?",
  example: "I write for the board.",
};
it("accepts one relevant question or an explicit decision to stop", () => {
  const text = JSON.stringify({ prompt });
  assert.deepEqual(parseSuggestion(text, input, true), { prompt });
  assert.deepEqual(parseSuggestion('{"prompt":null}', input, false), {
    prompt: null,
  });
  assert.deepEqual(
    parseSuggestion(
      JSON.stringify({ reply: prompt.example }),
      { ...input, mode: "write", field: "audience", text: "board" },
      false,
    ),
    { reply: prompt.example },
  );
});
it("falls back for malformed output, actions, answered fields and unsupported member questions", () => {
  assert.equal(parseSuggestion("bad", input, true), null);
  assert.equal(
    parseSuggestion(JSON.stringify({ prompt, publish: true }), input, true),
    null,
  );
  assert.equal(parseSuggestion(JSON.stringify({ prompt }), input, false), null);
  assert.equal(
    parseSuggestion(
      JSON.stringify({ prompt }),
      { ...input, profile: { audience: "board" } },
      true,
    ),
    null,
  );
});
