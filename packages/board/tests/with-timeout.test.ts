import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import { withTimeout } from "../src/board/with-timeout";

describe("with timeout", () => {
  it("resolves a fast promise and clears its timer", async () => {
    const clear = vi.spyOn(window, "clearTimeout");
    assert.equal(await withTimeout(Promise.resolve(1), 100), 1);
    assert.equal(clear.mock.calls.length, 1);
    clear.mockRestore();
  });

  it("preserves an underlying rejection and clears its timer", async () => {
    const clear = vi.spyOn(window, "clearTimeout");
    await assert.rejects(
      withTimeout(Promise.reject(new Error("inner")), 100),
      /inner/,
    );
    assert.equal(clear.mock.calls.length, 1);
    clear.mockRestore();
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
