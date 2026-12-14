import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import {
  addReply,
  createThread,
  deleteThread,
  loadThreads,
  markThreadRead,
  readError,
  resolveThread,
} from "../src/board/comments/api";
import {
  displayName,
  errorText,
  initials,
  timeLabel,
} from "../src/board/comments/format";
import { appendReply } from "../src/board/comments/state";
import type { CommentThread } from "../src/board/comments/types";

afterEach(() => {
  vi.unstubAllGlobals();
});

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const thread = (id = "t1"): CommentThread => ({
  id,
  x: 1,
  y: 2,
  createdAt: 1,
  updatedAt: 1,
  createdBy: "u",
  resolvedAt: null,
  objectId: null,
  offsetX: null,
  offsetY: null,
  unread: true,
  messages: [
    {
      id: "m1",
      body: "hello",
      createdAt: 1,
      author: { id: "u", email: "u@example.com" },
    },
  ],
});

describe("comment formatting", () => {
  it("formats relative times, names, initials, and errors", () => {
    const now = Date.now();
    assert.equal(timeLabel(now), "just now");
    assert.equal(timeLabel(now - 2 * 60_000), "2m");
    assert.equal(timeLabel(now - 3 * 3_600_000), "3h");
    assert.equal(timeLabel(now - 2 * 86_400_000), "2d");
    assert.equal(displayName({ id: "u", email: "ada@example.com" }), "ada");
    assert.equal(initials({ id: "u", email: "x", name: "Ada Lovelace" }), "AL");
    assert.equal(errorText(new Error("bad"), "fallback"), "bad");
    assert.equal(errorText("bad", "fallback"), "fallback");
  });

  it("appends a reply and updates thread metadata", () => {
    const updated = appendReply([thread()], "t1", {
      id: "m2",
      body: "reply",
      createdAt: 2,
      author: { id: "u", email: "u@example.com" },
    });
    assert.equal(updated[0]?.messages.length, 2);
    assert.equal(updated[0]?.updatedAt, 2);
    assert.equal(updated[0]?.unread, false);
  });
});

describe("comment API helpers", () => {
  it("parses errors", async () => {
    assert.equal(await readError(respond({ error: "nope" }, 400), "x"), "nope");
    assert.equal(await readError(respond({}, 500), "x"), "x");
  });

  it("loads, creates, resolves, deletes, marks, and replies", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(respond({ threads: [thread()] }))
      .mockResolvedValueOnce(respond({ thread: thread("t2") }))
      .mockResolvedValueOnce(respond({ ok: true }))
      .mockResolvedValueOnce(respond({ ok: true }))
      .mockResolvedValueOnce(respond({ ok: true }))
      .mockResolvedValueOnce(respond({ message: { id: "m2" } }));
    vi.stubGlobal("fetch", fetch);
    assert.equal((await loadThreads("d")).threads.length, 1);
    assert.equal((await createThread("d", 1, 2, "hi")).thread.id, "t2");
    await resolveThread("d", "t2", true);
    await deleteThread("d", "t2");
    await markThreadRead("d", "t2");
    assert.equal((await addReply("d", "t2", "reply")).message.id, "m2");
    assert.equal(fetch.mock.calls.length, 6);
  });

  it("surfaces request errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => respond({ error: "bad" }, 500)),
    );
    await assert.rejects(loadThreads("d"), /bad/);
    await assert.rejects(createThread("d", 1, 2, "hi"), /bad/);
    await assert.rejects(resolveThread("d", "t", true), /bad/);
    await assert.rejects(deleteThread("d", "t"), /bad/);
    await assert.rejects(markThreadRead("d", "t"), /bad/);
    await assert.rejects(addReply("d", "t", "x"), /bad/);
  });
});

describe("comment API error helpers", () => {
  it("falls back for non-JSON error bodies", async () => {
    const response = new Response("not json", { status: 500 });
    assert.equal(await readError(response, "fallback"), "fallback");
    const withError = new Response(JSON.stringify({ error: "server" }), {
      status: 500,
    });
    assert.equal(await readError(withError, "fallback"), "server");
  });

  it("formats old comment timestamps by date", () => {
    const old = Date.now() - 8 * 24 * 60 * 60 * 1000;
    assert.notEqual(timeLabel(old), "just now");
    assert.ok(timeLabel(old).length > 0);
  });
});
