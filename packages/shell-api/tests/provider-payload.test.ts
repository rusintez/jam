import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Env } from "../src/env";
import {
  signFileReadUrl,
  verifyFileReadSignature,
} from "../src/files/public-url";
import type { IThreadFileRow } from "../src/files/store";
import { rewriteProviderPayload } from "../src/thread/provider-payload";

const ROW: IThreadFileRow = {
  id: "file-1",
  workspace_id: "w1",
  thread_id: "t1",
  name: "picture.png",
  mime: "image/png",
  size: 3,
  r2_key: "thread-files/w1/t1/file-1",
  source: "upload",
  created_by: "u1",
  created_at: 1,
};

const envWithRow = (row: IThreadFileRow | null) =>
  ({
    AUTH_ORIGIN: "https://breezy.test",
    SESSION_SECRET: "test-secret",
    DB: {
      prepare: () => ({
        bind: () => ({
          first: async () => row,
        }),
      }),
    },
  }) as unknown as Env;

const imagePayload = () => ({
  model: "deepseek-flash",
  messages: [
    {
      role: "user",
      content: [
        { type: "text", text: "What is this?" },
        {
          type: "image_url",
          image_url: { url: "data:image/png;base64,shell-file:file-1" },
        },
      ],
    },
  ],
});

type IImageUrlBlock = { type?: string; image_url?: { url?: string } };

describe("provider payload image urls", () => {
  it("swaps marker data urls for short-lived signed file urls", async () => {
    const env = envWithRow(ROW);
    const source = imagePayload();
    const rewritten = (await rewriteProviderPayload(
      env,
      "t1",
      source,
    )) as typeof source;
    const block = rewritten.messages[0]!.content[1] as IImageUrlBlock;
    const url = block.image_url?.url ?? "";
    assert.match(
      url,
      /^https:\/\/breezy\.test\/api\/public\/files\/file-1\?exp=\d+&sig=[A-Za-z0-9_-]+$/,
    );
    assert.equal(
      (source.messages[0]!.content[1] as IImageUrlBlock).image_url?.url,
      "data:image/png;base64,shell-file:file-1",
    );
    const parsed = new URL(url);
    assert.equal(
      await verifyFileReadSignature(
        env,
        "file-1",
        Number(parsed.searchParams.get("exp")),
        parsed.searchParams.get("sig") ?? "",
      ),
      true,
    );
  });

  it("leaves payloads without markers untouched", async () => {
    const env = envWithRow(ROW);
    const payload = {
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: "no image" }],
        },
      ],
    };
    assert.equal(await rewriteProviderPayload(env, "t1", payload), payload);
  });
});

describe("provider payload missing images", () => {
  it("replaces markers whose file is missing or owned elsewhere", async () => {
    for (const row of [null, { ...ROW, thread_id: "other" }]) {
      const rewritten = (await rewriteProviderPayload(
        envWithRow(row),
        "t1",
        imagePayload(),
      )) as { messages: Array<{ content: unknown[] }> };
      assert.deepEqual(rewritten.messages[0]!.content[1], {
        type: "text",
        text: "[Image unavailable]",
      });
    }
  });
});

describe("file read url signatures", () => {
  it("signs, verifies, and expires urls", async () => {
    const env = envWithRow(ROW);
    const now = 1_800_000_000_000;
    const url = await signFileReadUrl(env, "file-1", now);
    const parsed = new URL(url);
    const exp = Number(parsed.searchParams.get("exp"));
    const sig = parsed.searchParams.get("sig") ?? "";
    assert.equal(
      await verifyFileReadSignature(env, "file-1", exp, sig, now),
      true,
    );
    assert.equal(
      await verifyFileReadSignature(env, "file-2", exp, sig, now),
      false,
    );
    assert.equal(
      await verifyFileReadSignature(env, "file-1", exp, sig, now + 4_000_000),
      false,
    );
  });

  it("keeps the same url within a time bucket", async () => {
    const env = envWithRow(ROW);
    const now = 1_800_000_000_000;
    const first = await signFileReadUrl(env, "file-1", now);
    const second = await signFileReadUrl(env, "file-1", now + 60_000);
    const next = await signFileReadUrl(env, "file-1", now + 3_600_000);
    assert.equal(first, second);
    assert.notEqual(first, next);
  });
});
