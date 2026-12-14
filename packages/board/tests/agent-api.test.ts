import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import {
  askAgent,
  attachmentUrl,
  compactAgent,
  loadHistory,
  markApplied,
  readError,
  uploadAttachment,
} from "../src/board/agent/api";

afterEach(() => {
  vi.unstubAllGlobals();
});

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

describe("agent API helpers", () => {
  it("reads string, object, and fallback errors", async () => {
    assert.equal(
      await readError(respond({ error: "nope" }, 400), "fallback"),
      "nope",
    );
    assert.equal(
      await readError(
        respond({ error: { issues: [{ message: "bad" }] } }, 400),
        "fallback",
      ),
      "bad",
    );
    assert.equal(await readError(respond({}, 500), "fallback"), "fallback");
  });

  it("builds attachment URLs", () => {
    assert.equal(attachmentUrl(undefined, "a"), undefined);
    assert.equal(
      attachmentUrl("doc", "a"),
      "/api/docs/doc/agent/attachments/a",
    );
  });

  it("loads history and marks messages applied", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(respond({ messages: [], nextCursor: null }))
      .mockResolvedValueOnce(respond({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    const history = await loadHistory("doc", 4);
    assert.equal(history.messages.length, 0);
    await markApplied("doc", "msg");
    assert.match(String(fetch.mock.calls[0]?.[0]), /before=4/);
  });

  it("compacts, asks, and uploads", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(respond({ ok: true }))
      .mockResolvedValueOnce(respond({ message: { id: "m" } }))
      .mockResolvedValueOnce(respond({ attachment: { id: "a" } }));
    vi.stubGlobal("fetch", fetch);
    await compactAgent("doc");
    assert.equal((await askAgent("doc", "hello", "{}", [])).id, "m");
    const uploaded = await uploadAttachment(
      "doc",
      new File(["x"], "x.txt", { type: "text/plain" }),
    );
    assert.equal(uploaded.attachment.id, "a");
  });

  it("surfaces server errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => respond({ error: "bad" }, 500)),
    );
    await assert.rejects(compactAgent("doc"), /bad/);
    await assert.rejects(askAgent("doc", "x", "{}", []), /bad/);
    await assert.rejects(
      uploadAttachment("doc", new File(["x"], "x.txt")),
      /bad/,
    );
    await assert.rejects(loadHistory("doc"), /bad/);
  });
});

describe("agent API defensive branches", () => {
  it("stringifies object errors and handles invalid JSON", async () => {
    assert.equal(
      await readError(respond({ error: { message: "x" } }, 400), "fallback"),
      '{"message":"x"}',
    );
    const invalid = new Response("not json", { status: 500 });
    assert.equal(await readError(invalid, "fallback"), "fallback");
  });

  it("ignores markApplied network failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await assert.doesNotReject(markApplied("doc", "msg"));
  });
});
