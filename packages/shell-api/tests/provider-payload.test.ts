import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Env } from "../src/env";
import {
  ensureFileDownloadUrl,
  FILE_URL_TTL_SECONDS,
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

const envWithRow = (initial: IThreadFileRow | null) => {
  let row = initial;
  let updates = 0;
  const env = {
    AUTH_ORIGIN: "https://breezy.test",
    SESSION_SECRET: "test-secret",
    DB: {
      prepare: (sql: string) => ({
        bind: (...args: unknown[]) => ({
          first: async () => row,
          run: async () => {
            updates += 1;
            if (sql.includes("UPDATE thread_files") && row) {
              row = {
                ...row,
                download_url: args[0] as string,
                download_url_expires_at: args[1] as number,
              };
            }
          },
        }),
      }),
    },
  } as unknown as Env;
  return { env, getRow: () => row, updates: () => updates };
};

type IImagePayload = {
  model: string;
  messages: Array<{
    role: string;
    content: Array<{
      type: string;
      text?: string;
      image_url?: { url: string };
    }>;
  }>;
};

const imagePayload = (): IImagePayload => ({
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
  it("swaps marker urls for a stored signed file url", async () => {
    const state = envWithRow(ROW);
    const now = 1_800_000_000_000;
    const rewritten = (await rewriteProviderPayload(
      state.env,
      "t1",
      imagePayload(),
      now,
    )) as ReturnType<typeof imagePayload>;
    const block = rewritten.messages[0]!.content[1] as IImageUrlBlock;
    const url = block.image_url?.url ?? "";
    assert.match(
      url,
      /^https:\/\/breezy\.test\/api\/public\/files\/file-1\?exp=\d+&sig=[A-Za-z0-9_-]+$/,
    );
    assert.equal(state.getRow()?.download_url, url);
    const parsed = new URL(url);
    assert.equal(
      await verifyFileReadSignature(
        state.env,
        "file-1",
        Number(parsed.searchParams.get("exp")),
        parsed.searchParams.get("sig") ?? "",
        now,
      ),
      true,
    );
  });
});

describe("provider payload url reuse", () => {
  it("reuses the stored url across hours without regenerating", async () => {
    const state = envWithRow(ROW);
    const now = 1_800_000_000_000;
    const first = (await rewriteProviderPayload(
      state.env,
      "t1",
      imagePayload(),
      now,
    )) as IImagePayload;
    const second = (await rewriteProviderPayload(
      state.env,
      "t1",
      imagePayload(),
      now + 3_600_000,
    )) as IImagePayload;
    assert.equal(
      (second.messages[0]!.content[1] as IImageUrlBlock).image_url?.url,
      (first.messages[0]!.content[1] as IImageUrlBlock).image_url?.url,
    );
    assert.equal(state.updates(), 1);
  });

  it("leaves payloads without markers untouched", async () => {
    const state = envWithRow(ROW);
    const payload = {
      messages: [
        { role: "user", content: [{ type: "text", text: "no image" }] },
      ],
    };
    assert.equal(
      await rewriteProviderPayload(state.env, "t1", payload),
      payload,
    );
  });
});

describe("provider payload missing images", () => {
  it("replaces markers whose file is missing or owned elsewhere", async () => {
    for (const row of [null, { ...ROW, thread_id: "other" }]) {
      const state = envWithRow(row);
      const rewritten = (await rewriteProviderPayload(
        state.env,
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
    const env = envWithRow(ROW).env;
    const now = 1_800_000_000_000;
    const url = await signFileReadUrl(env, "file-1", now);
    const parsed = new URL(url);
    const exp = Number(parsed.searchParams.get("exp"));
    const sig = parsed.searchParams.get("sig") ?? "";
    assert.equal(exp, Math.floor(now / 1000) + FILE_URL_TTL_SECONDS);
    assert.equal(
      await verifyFileReadSignature(env, "file-1", exp, sig, now),
      true,
    );
    assert.equal(
      await verifyFileReadSignature(env, "file-2", exp, sig, now),
      false,
    );
    assert.equal(
      await verifyFileReadSignature(
        env,
        "file-1",
        exp,
        sig,
        now + FILE_URL_TTL_SECONDS * 1000 + 1000,
      ),
      false,
    );
  });

  it("forces a fresh url only when renewal is requested", async () => {
    const state = envWithRow(ROW);
    const now = 1_800_000_000_000;
    const first = await ensureFileDownloadUrl(state.env, state.getRow()!, {
      now,
    });
    const cached = await ensureFileDownloadUrl(state.env, state.getRow()!, {
      now: now + 3_600_000,
    });
    const renewed = await ensureFileDownloadUrl(state.env, state.getRow()!, {
      force: true,
      now: now + 3_600_000,
    });
    assert.equal(first.renewed, true);
    assert.equal(cached.renewed, false);
    assert.equal(cached.url, first.url);
    assert.equal(renewed.renewed, true);
    assert.notEqual(renewed.url, first.url);
  });
});
