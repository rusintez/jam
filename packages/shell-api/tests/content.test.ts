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

const fakeEnv = (row: IThreadFileRow | null) =>
  ({
    DB: {
      prepare: () => ({
        bind: () => ({
          first: async () => row,
        }),
      }),
    },
    BUCKET: {
      get: async () => {
        throw new Error("R2 should not be read for model input");
      },
    },
  }) as unknown as Env;

describe("model image content", () => {
  it("turns owned image attachments into marker image content with a text label", async () => {
    const env = fakeEnv(rowOf());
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
      { type: "image", mimeType: "image/png", data: "shell-file:file-1" },
      { type: "text", text: "What is this?" },
    ]);
  });
});

describe("model file content safety", () => {
  it("does not reference files owned by another thread", async () => {
    const env = fakeEnv(rowOf({ thread_id: "t2" }));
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
  });

  it("rejects oversized images and unsupported formats", async () => {
    const env = fakeEnv(rowOf({ size: 33 * 1024 * 1024 }));
    assert.equal(
      await contentFromParts(env, "t1", [
        {
          type: "file",
          id: FILE_ID,
          name: "huge.png",
          mime: "image/png",
          size: 33 * 1024 * 1024,
        },
      ]),
      "[File: huge.png]",
    );
    const svgEnv = fakeEnv(rowOf({ name: "icon.svg", mime: "image/svg+xml" }));
    assert.equal(
      await contentFromParts(svgEnv, "t1", [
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

describe("model text content", () => {
  it("keeps text-only messages as plain strings", async () => {
    const env = fakeEnv(null);
    assert.equal(
      await contentFromParts(env, "t1", [
        { type: "text", text: "hello" },
        { type: "markdown", markdown: "**world**" },
      ]),
      "hello **world**",
    );
  });
});
