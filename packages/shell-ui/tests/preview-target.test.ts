import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import { previewTarget } from "../src/shell/ui/studio/use-preview-bridge";

const preview = "https://preview.example/p/a/v/";
const point = { x: 30, y: 20 };
const frameWith = (
  postMessage: (data: unknown, origin: string, ports: MessagePort[]) => void,
) => ({ postMessage }) as unknown as Window;

describe("Studio preview hit testing", () => {
  it("matches each tap to its own reply and keeps only text and selector", async () => {
    const pending: MessagePort[] = [];
    const frame = frameWith((data, origin, [port]) => {
      assert.equal(origin, "https://preview.example");
      assert.deepEqual(data, { type: "shell-preview:target", ...point });
      pending.push(port);
    });
    const first = previewTarget(frame, preview, point);
    const second = previewTarget(frame, preview, point);
    pending[1].postMessage(
      {
        text: "Hero subtitle",
        selector: "#hero p",
        x: 99,
      },
      [],
    );
    pending[0].postMessage({ text: "Price" }, []);
    assert.deepEqual(await second, {
      text: "Hero subtitle",
      selector: "#hero p",
    });
    assert.deepEqual(await first, { text: "Price" });
    pending.forEach(port => port.close());
  });

  it("falls back to the original point for missing, stale or malformed previews", async () => {
    assert.deepEqual(await previewTarget(null, preview, point), {});
    const invalid = frameWith((_, __, [port]) => {
      port.postMessage({ text: "x".repeat(501) });
      port.close();
    });
    assert.deepEqual(await previewTarget(invalid, preview, point), {});
    vi.useFakeTimers();
    try {
      const silent = frameWith((_, __, [port]) => port.close());
      const response = previewTarget(silent, preview, point);
      await vi.advanceTimersByTimeAsync(501);
      assert.deepEqual(await response, {});
    } finally {
      vi.useRealTimers();
    }
  });
});
