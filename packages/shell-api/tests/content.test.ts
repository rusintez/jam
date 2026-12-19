import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Env } from "../src/env";
import type { IThreadFileRow } from "../src/files/store";
import { contentFromParts } from "../src/thread/content";

const FILE_ID = "file-1";

const rowOf = (patch: Partial<IThreadFileRow> = {}): IThreadFileRow => ({
  id: FILE_ID,
  workspace_id: "w1",
  thread_id: "t1",
  name: "picture.png",
  mime: "image/png",
  size: 3,
  r2_key: "thread-files/w1/t1/file-1",
  source: "upload",
  created_by: "u1",
  created_at: 1,
  ...patch,
});

const fakeEnv = (
  row: IThreadFileRow | null,
  bytes = new Uint8Array([1, 2, 3]),
) => {
  let reads = 0;
  const env = {
    DB: {
      prepare: () => ({
        bind: () => ({
          first: async () => row,
        }),
      }),
    },
    BUCKET: {
      get: async () => {
        reads += 1;
        return { arrayBuffer: async () => new Uint8Array(bytes).buffer };
      },
    },
  } as unknown as Env;
  return { env, reads: () => reads };
};

describe("model image content", () => {
  it("turns owned image attachments into image content with a text label", async () => {
    const { env } = fakeEnv(rowOf());
    const content = await contentFromParts(env, "t1", [
      {
        type: "file",
        id: FILE_ID,
        name: "picture.png",
        mime: "image/png",
        size: 3,
      },
      { type: "text", text: "What is this?" },
    ]);
    assert.deepEqual(content, [
      { type: "text", text: "[Attached image: picture.png]" },
      { type: "image", mimeType: "image/png", data: "AQID" },
      { type: "text", text: "What is this?" },
    ]);
  });
});

describe("model file content safety", () => {
  it("never reads files owned by another thread", async () => {
    const { env, reads } = fakeEnv(rowOf({ thread_id: "t2" }));
    const content = await contentFromParts(env, "t1", [
      {
        type: "file",
        id: FILE_ID,
        name: "picture.png",
        mime: "image/png",
        size: 3,
      },
    ]);
    assert.equal(content, "[File: picture.png]");
    assert.equal(reads(), 0);
  });
});

describe("model text and unsupported files", () => {
  it("keeps text-only messages as plain strings and skips unsupported images", async () => {
    const { env } = fakeEnv(rowOf({ name: "icon.svg", mime: "image/svg+xml" }));
    assert.equal(
      await contentFromParts(env, "t1", [
        { type: "text", text: "hello" },
        { type: "markdown", markdown: "**world**" },
      ]),
      "hello **world**",
    );
    assert.equal(
      await contentFromParts(env, "t1", [
        {
          type: "file",
          id: FILE_ID,
          name: "icon.svg",
          mime: "image/svg+xml",
          size: 3,
        },
      ]),
      "[File: icon.svg]",
    );
  });
});
