import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import { formatTextCommand } from "../src/board/selection/format-text";

afterEach(() => vi.restoreAllMocks());

describe("selection text formatting", () => {
  it("forces inline styles before running the command", () => {
    const exec = vi.spyOn(document, "execCommand").mockReturnValue(true);
    formatTextCommand("insertOrderedList");
    assert.deepEqual(exec.mock.calls, [
      ["styleWithCSS", false, "false"],
      ["insertOrderedList"],
    ]);
  });
});
