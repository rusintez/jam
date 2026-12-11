import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  addsBoardObjects,
  fallbackSuggestionList,
  parseSuggestionList,
} from "../src/suggestions";

describe("suggestions", () => {
  it("parses a JSON array from prose or fences", () => {
    assert.deepEqual(
      parseSuggestionList('Here:\n```json\n["Add owners", "Add risks"]\n```'),
      ["Add owners", "Add risks"],
    );
  });

  it("trims, filters, dedupes, and caps at three", () => {
    assert.deepEqual(
      parseSuggestionList('["  One  ", 4, "", "One", "Two", "Three", "Four"]'),
      ["One", "Two", "Three"],
    );
  });

  it("accepts an object with a suggestions array", () => {
    assert.deepEqual(
      parseSuggestionList('{"suggestions":["Add owners","Add risks"]}'),
      ["Add owners", "Add risks"],
    );
  });

  it("caps chip length", () => {
    const [chip] = parseSuggestionList(JSON.stringify(["x".repeat(120)]));
    assert.equal(chip?.length, 80);
  });

  it("returns no chips for malformed output", () => {
    assert.deepEqual(parseSuggestionList("not json"), []);
    assert.deepEqual(parseSuggestionList('{"chip":"no"}'), []);
  });
});

describe("suggestion fallbacks", () => {
  it("recognizes actions that create board objects", () => {
    assert.equal(addsBoardObjects([{ type: "add_sticky" }]), true);
    assert.equal(addsBoardObjects([{ type: "add_image" }]), true);
    assert.equal(addsBoardObjects([{ type: "move_object" }]), false);
    assert.equal(addsBoardObjects([]), false);
  });

  it("always returns three fallback chips", () => {
    for (const selected of [true, false]) {
      for (const hasObjects of [true, false]) {
        assert.equal(fallbackSuggestionList(selected, hasObjects).length, 3);
      }
    }
  });

  it("falls back by board state", () => {
    assert.deepEqual(
      fallbackSuggestionList(true, true)[0],
      "Explain the selected object",
    );
    assert.deepEqual(
      fallbackSuggestionList(false, true)[0],
      "Summarize this board",
    );
    assert.deepEqual(
      fallbackSuggestionList(false, false)[0],
      "Sketch a 3-step flow",
    );
  });
});
