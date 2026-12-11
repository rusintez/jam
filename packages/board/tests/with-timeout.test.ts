import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import { withTimeout } from "../src/board/with-timeout";

describe("with timeout", () => {
  it("resolves a fast promise", async () => {
    assert.equal(await withTimeout(Promise.resolve(1), 100), 1);
  });

  it("preserves an underlying rejection", async () => {
    await assert.rejects(
      withTimeout(Promise.reject(new Error("inner")), 100),
      /inner/,
    );
  });

  it("rejects a slow promise", async () => {
    vi.useFakeTimers();
    const pending = withTimeout(new Promise(() => {}), 10);
    const caught = assert.rejects(pending, /timed out/);
    await vi.advanceTimersByTimeAsync(11);
    await caught;
    vi.useRealTimers();
  });
});
