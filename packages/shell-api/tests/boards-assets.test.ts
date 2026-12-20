import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  readBoardAsset,
  readBoardThumbnail,
  storeBoardAsset,
  storeBoardThumbnail,
} from "../src/boards/assets";
import { createBoard, listBoards } from "../src/boards/store";
import { createFakeBoardsEnv } from "./helpers/fake-boards-env";

const setup = async () => {
  const fake = createFakeBoardsEnv();
  const board = await createBoard(fake.env, fake.principal, fake.workspaceId, {
    title: "Assets",
  });
  return { fake, board };
};

describe("board image assets", () => {
  it("stores and reads image assets", async () => {
    const { fake, board } = await setup();
    const file = new File(["png-bytes"], "shot.png", { type: "image/png" });
    const asset = await storeBoardAsset(fake.env, {
      boardId: board.id,
      workspaceId: fake.workspaceId,
      uploadedBy: fake.principal.id,
      file,
    });
    assert.match(asset.url, new RegExp(board.id));
    const stored = await readBoardAsset(fake.env, {
      boardId: board.id,
      workspaceId: fake.workspaceId,
      assetId: asset.id,
    });
    const body = await new Response(stored!.body).arrayBuffer();
    assert.equal(new TextDecoder().decode(body), "png-bytes");
  });

  it("returns null for missing assets", async () => {
    const { fake, board } = await setup();
    assert.equal(
      await readBoardAsset(fake.env, {
        boardId: board.id,
        workspaceId: fake.workspaceId,
        assetId: "missing",
      }),
      null,
    );
  });
});

describe("board image validation", () => {
  it("rejects non-images and oversized images", async () => {
    const { fake, board } = await setup();
    await assert.rejects(
      storeBoardAsset(fake.env, {
        boardId: board.id,
        workspaceId: fake.workspaceId,
        uploadedBy: fake.principal.id,
        file: new File(["text"], "notes.txt", { type: "text/plain" }),
      }),
      /Expected an image/,
    );
    const big = {
      type: "image/png",
      size: 10 * 1024 * 1024 + 1,
    } as File;
    await assert.rejects(
      storeBoardAsset(fake.env, {
        boardId: board.id,
        workspaceId: fake.workspaceId,
        uploadedBy: fake.principal.id,
        file: big,
      }),
      /exceeds 10MiB/,
    );
  });
});

describe("board thumbnails", () => {
  it("validates thumbnail type and size", async () => {
    const { fake, board } = await setup();
    await assert.rejects(
      storeBoardThumbnail(fake.env, {
        boardId: board.id,
        workspaceId: fake.workspaceId,
        contentType: "image/gif",
        body: new ArrayBuffer(4),
      }),
      /Unsupported thumbnail/,
    );
    await assert.rejects(
      storeBoardThumbnail(fake.env, {
        boardId: board.id,
        workspaceId: fake.workspaceId,
        contentType: "image/webp",
        body: new ArrayBuffer(0),
      }),
      /Invalid thumbnail size/,
    );
  });

  it("stores and replaces thumbnails", async () => {
    const { fake, board } = await setup();
    const first = await storeBoardThumbnail(fake.env, {
      boardId: board.id,
      workspaceId: fake.workspaceId,
      contentType: "image/webp",
      body: new Uint8Array([1, 2, 3]).buffer,
    });
    const second = await storeBoardThumbnail(fake.env, {
      boardId: board.id,
      workspaceId: fake.workspaceId,
      contentType: "image/png",
      body: new Uint8Array([4, 5]).buffer,
    });
    assert.equal(second.rev >= first.rev, true);
    assert.equal(fake.bucket.objects.size, 1);
    const thumb = await readBoardThumbnail(fake.env, board.id);
    assert.equal(thumb?.httpMetadata?.contentType, "image/png");
    const headers = new Headers();
    thumb?.writeHttpMetadata(headers);
    assert.equal(headers.get("content-type"), "image/png");
  });
});

describe("board thumbnail revisions", () => {
  it("exposes thumbnail revisions in board summaries", async () => {
    const { fake, board } = await setup();
    const saved = await storeBoardThumbnail(fake.env, {
      boardId: board.id,
      workspaceId: fake.workspaceId,
      contentType: "image/webp",
      body: new Uint8Array([1, 2]).buffer,
    });
    const listed = await listBoards(
      fake.env,
      fake.principal.id,
      fake.workspaceId,
    );
    assert.equal(listed[0]?.thumbnailRev, saved.rev);
  });

  it("returns null when no thumbnail exists", async () => {
    const { fake, board } = await setup();
    assert.equal(await readBoardThumbnail(fake.env, board.id), null);
    assert.equal(await readBoardThumbnail(fake.env, "missing"), null);
  });
});
