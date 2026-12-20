  createBoardVersion,
  getBoardShare,
  listBoardLinks,
  listBoardVersions,
  publicBoardByToken,
  restoreBoardVersion,
  setBoardShare,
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
