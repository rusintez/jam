import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { fetchRemoteImage } from "../src/remote-fetch";

const start = new URL("https://example.com/a.png");

describe("remote image redirects", () => {
  it("returns a successful direct response", async () => {
    const response = new Response("ok", { status: 200 });
    const result = await fetchRemoteImage(start, async () => response);
    assert.equal(result, response);
  });

  it("blocks a redirect to a private host", async () => {
    const result = await fetchRemoteImage(
      start,
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://127.0.0.1/secret" },
        }),
    );
    assert.equal(result, null);
  });

  it("follows a safe redirect", async () => {
    const responses = [
      new Response(null, {
        status: 302,
        headers: { location: "https://cdn.example.com/a.png" },
      }),
      new Response("ok", { status: 200 }),
    ];
    const result = await fetchRemoteImage(start, async () =>
      responses.shift()!,
    );
    assert.ok(result?.ok);
  });

  it("stops after the hop limit", async () => {
    let calls = 0;
    const result = await fetchRemoteImage(
      start,
      async () => {
        calls += 1;
        return new Response(null, {
          status: 302,
          headers: { location: "https://example.com/loop" },
        });
      },
      2,
    );
    assert.equal(result, null);
    assert.equal(calls, 2);
  });
});
