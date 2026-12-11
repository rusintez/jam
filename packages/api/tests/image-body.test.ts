import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { readLimitedBody } from "../src/image-body";

describe("limited image body", () => {
  it("reads a body within the limit", async () => {
    const body = await readLimitedBody(
      new Response(new Uint8Array([1, 2, 3])),
      10,
    );
    assert.deepEqual([...body!], [1, 2, 3]);
  });

  it("combines multiple chunks", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2]));
        controller.enqueue(new Uint8Array([3]));
        controller.close();
      },
    });
    const body = await readLimitedBody(new Response(stream), 10);
    assert.deepEqual([...body!], [1, 2, 3]);
  });

  it("handles a response without a stream", async () => {
    const body = await readLimitedBody(new Response(null), 10);
    assert.equal(body?.byteLength, 0);
  });

  it("rejects an oversized declared length", async () => {
    const response = new Response("x", {
      headers: { "content-length": "20" },
    });
    assert.equal(await readLimitedBody(response, 10), null);
  });

  it("rejects a stream that exceeds the limit", async () => {
    assert.equal(await readLimitedBody(new Response("x".repeat(20)), 10), null);
  });
});
