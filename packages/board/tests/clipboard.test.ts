import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import { copyText } from "../src/board/clipboard";

afterEach(() => vi.restoreAllMocks());

describe("clipboard", () => {
  it("uses the async clipboard when available", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    assert.equal(await copyText("hello"), true);
    assert.equal(writeText.mock.calls[0]?.[0], "hello");
  });

  it("falls back when the async clipboard rejects", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("no")) },
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: vi.fn().mockReturnValue(true),
    });
    const trigger = document.createElement("button");
    document.body.append(trigger);
    trigger.focus();
    assert.equal(await copyText("hello"), true);
    assert.equal(document.querySelectorAll("textarea").length, 0);
    assert.equal(document.activeElement, trigger);
    trigger.remove();
  });

  it("returns false when both paths fail", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("no")) },
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: vi.fn(() => {
        throw new Error("blocked");
      }),
    });
    assert.equal(await copyText("hello"), false);
  });
});
