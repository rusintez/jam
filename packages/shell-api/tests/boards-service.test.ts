import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { applyBoardActions } from "../src/boards/commands";
import {
  archiveBoard,
  createBoard,
  createBoardVersion,
  getBoardAccess,
  getBoardSnapshot,
  getBoardShare,
  listBoardLinks,
  listBoardVersions,
  listBoards,
  mutateBoardSnapshot,
  publicBoardByToken,
  renameBoard,
  requireBoardAccess,
  restoreBoardVersion,
  saveBoardSnapshot,
  setBoardShare,
} from "../src/boards/store";
import { ShellServiceError } from "../src/mcp/service/core";
import { createFakeBoardsEnv } from "./helpers/fake-boards-env";

const createLinkedBoard = async (fake = createFakeBoardsEnv()) => {
  const board = await createBoard(fake.env, fake.principal, fake.workspaceId, {
    title: "Roadmap",
    linkThreadId: fake.threadId,
  });
  return { fake, board };
};

describe("board creation and listing", () => {
  it("creates a linked board with an initial snapshot", async () => {
    const { fake, board } = await createLinkedBoard();
    assert.equal(board.title, "Roadmap");
    assert.equal(board.role, "owner");
    const snapshot = await getBoardSnapshot(fake.env, board.id);
    assert.equal(snapshot.rev, 1);
    assert.equal(snapshot.snapshot?.doc.title, "Roadmap");
    assert.equal(fake.workspaceEvents.length > 0, true);
    assert.equal(
      fake.threadRequests.some(request =>
        request.path.endsWith("/system-messages"),
      ),
      true,
    );
  });
});

describe("board listing", () => {
  it("lists boards for principals and linked thread members", async () => {
    const { fake, board } = await createLinkedBoard();
    const ownerList = await listBoards(
      fake.env,
      fake.principal.id,
      fake.workspaceId,
    );
    assert.deepEqual(
      ownerList.map(item => [item.id, item.role]),
      [[board.id, "owner"]],
    );
    const memberList = await listBoards(
      fake.env,
      fake.member.id,
      fake.workspaceId,
      fake.threadId,
    );
    assert.deepEqual(
      memberList.map(item => [item.id, item.role]),
      [[board.id, "editor"]],
    );
    const workspaceList = await listBoards(
      fake.env,
      fake.member.id,
      fake.workspaceId,
    );
    assert.equal(workspaceList.length, 1);
  });
});

describe("board creation permissions", () => {
  it("rejects creation by members and access by outsiders", async () => {
    const fake = createFakeBoardsEnv();
    await assert.rejects(
      createBoard(fake.env, fake.member, fake.workspaceId, {
        title: "Nope",
      }),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 403,
    );
    const board = await createBoard(
      fake.env,
      fake.principal,
      fake.workspaceId,
      { title: "Private" },
    );
    assert.equal(
      await getBoardAccess(fake.env, fake.outsider.id, board.id),
      null,
    );
    assert.equal(
      await getBoardAccess(fake.env, fake.member.id, board.id),
      null,
    );
  });
});

describe("board listing permissions", () => {
  it("rejects listing an inaccessible thread", async () => {
    const fake = createFakeBoardsEnv();
    await assert.rejects(
      listBoards(fake.env, fake.outsider.id, fake.workspaceId, fake.threadId),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 403,
    );
  });
});

describe("board roles and write access", () => {
  it("derives viewer access from a read-only link grant", async () => {
    const { fake, board } = await createLinkedBoard();
    await fake.db.db
      .prepare(
        "UPDATE thread_resource_links SET access_json = ? WHERE resource_id = ?",
      )
      .run(
        JSON.stringify({ inspect: true, use: true, write: false }),
        board.id,
      );
    const access = await getBoardAccess(fake.env, fake.member.id, board.id);
    assert.equal(access?.role, "viewer");
    assert.equal(access?.isPrincipal, false);
    await assert.rejects(
      requireBoardAccess(fake.env, fake.member.id, board.id, true),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 403,
    );
    const readable = await requireBoardAccess(
      fake.env,
      fake.member.id,
      board.id,
    );
    assert.equal(readable.role, "viewer");
  });

  it("treats a read-only thread as viewer access", async () => {
    const { fake, board } = await createLinkedBoard();
    await fake.db.db
      .prepare("UPDATE threads SET read_only = 1, kind = 'thread' WHERE id = ?")
      .run(fake.threadId);
    const access = await getBoardAccess(fake.env, fake.member.id, board.id);
    assert.equal(access?.role, "viewer");
  });
});

describe("board rename and archive", () => {
  it("renames the board, snapshot, and resource", async () => {
    const { fake, board } = await createLinkedBoard();
    await assert.rejects(
      renameBoard(fake.env, fake.member, board.id, "Hack"),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 403,
    );
    const renamed = await renameBoard(
      fake.env,
      fake.principal,
      board.id,
      "Roadmap v2",
    );
    assert.equal(renamed.title, "Roadmap v2");
    const snapshot = await getBoardSnapshot(fake.env, board.id);
    assert.equal(snapshot.snapshot?.doc.title, "Roadmap v2");
    assert.equal(
      fake.workspaceEvents.some(
        event => (event as { type?: string }).type === "resource.updated",
      ),
      true,
    );
  });

  it("archives boards and removes active access", async () => {
    const { fake, board } = await createLinkedBoard();
    await assert.rejects(
      archiveBoard(fake.env, fake.member, board.id),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 403,
    );
    const archived = await archiveBoard(fake.env, fake.principal, board.id);
    assert.equal(archived.archived, true);
    assert.equal(
      await getBoardAccess(fake.env, fake.principal.id, board.id),
      null,
    );
    assert.equal(
      (await listBoards(fake.env, fake.principal.id, fake.workspaceId)).length,
      0,
    );
  });
});

describe("board snapshot revisions", () => {
  it("rejects stale revisions and mutates through the DO", async () => {
    const { fake, board } = await createLinkedBoard();
    const current = await getBoardSnapshot(fake.env, board.id);
    await assert.rejects(
      saveBoardSnapshot(fake.env, board.id, current.snapshot!, "owner", "999"),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 409,
    );
    await assert.rejects(
      saveBoardSnapshot(
        fake.env,
        board.id,
        current.snapshot!,
        "owner",
        "not-a-number",
      ),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 409,
    );
    const saved = await saveBoardSnapshot(
      fake.env,
      board.id,
      current.snapshot!,
      "owner",
      String(current.rev),
    );
    assert.equal(saved.rev, 2);
  });

  it("applies mutations against the latest revision", async () => {
    const { fake, board } = await createLinkedBoard();
    const result = await mutateBoardSnapshot(
      fake.env,
      board.id,
      "owner",
      snapshot =>
        applyBoardActions(snapshot, [
          { type: "add_sticky", text: "Ship it", x: 10, y: 20 },
          { type: "set_title", title: "Launch" },
        ]).snapshot,
    );
    assert.equal(result.snapshot.doc.title, "Launch");
    assert.equal(result.snapshot.doc.order.length, 1);
    assert.equal(result.rev, 2);
  });
});

describe("board templates and links", () => {
  it("creates templated boards and lists linked threads", async () => {
    const fake = createFakeBoardsEnv();
    const board = await createBoard(
      fake.env,
      fake.principal,
      fake.workspaceId,
      {
        title: "Kanban",
        template: "kanban",
        linkThreadId: fake.threadId,
      },
    );
    const snapshot = await getBoardSnapshot(fake.env, board.id);
    assert.equal((snapshot.snapshot?.doc.order.length ?? 0) > 0, true);
    const links = await listBoardLinks(fake.env, board.id);
    assert.equal(links.length, 1);
    assert.equal(links[0]?.threadId, fake.threadId);
    assert.equal(links[0]?.access.write, true);
    assert.equal(links[0]?.title, "Shared thread");
  });
});

describe("board public shares", () => {
  it("enables, resolves, and revokes public share tokens", async () => {
    const { fake, board } = await createLinkedBoard();
    assert.equal(
      (await getBoardShare(fake.env, fake.principal, board.id)).token,
      null,
    );
    const enabled = await setBoardShare(
      fake.env,
      fake.principal,
      board.id,
      true,
    );
    assert.equal(Boolean(enabled.token), true);
    assert.equal(
      (await getBoardShare(fake.env, fake.principal, board.id)).token,
      enabled.token,
    );
    const shared = await publicBoardByToken(fake.env, enabled.token!);
    assert.equal(shared?.board.id, board.id);
    assert.equal(shared?.snapshot?.doc.title, "Roadmap");
    await setBoardShare(fake.env, fake.principal, board.id, false);
    assert.equal(await publicBoardByToken(fake.env, enabled.token!), null);
  });
});

describe("board version history", () => {
  it("lists, snapshots, and restores board versions", async () => {
    const { fake, board } = await createLinkedBoard();
    const initial = await listBoardVersions(fake.env, board.id);
    assert.equal(initial.versions.length, 1);
    await createBoardVersion(fake.env, board.id, fake.principal);
    const manual = await listBoardVersions(fake.env, board.id);
    assert.equal(manual.versions.length, 2);
    await mutateBoardSnapshot(
      fake.env,
      board.id,
      "owner",
      snapshot =>
        applyBoardActions(snapshot, [{ type: "set_title", title: "Changed" }])
          .snapshot,
    );
    const changed = await getBoardSnapshot(fake.env, board.id);
    assert.equal(changed.snapshot?.doc.title, "Changed");
    const oldest = manual.versions.at(-1)!;
    await restoreBoardVersion(fake.env, board.id, oldest.id, fake.principal);
    const restored = await getBoardSnapshot(fake.env, board.id);
    assert.equal(restored.snapshot?.doc.title, "Roadmap");
    await assert.rejects(
      restoreBoardVersion(fake.env, board.id, "missing", fake.principal),
    );
  });
});
