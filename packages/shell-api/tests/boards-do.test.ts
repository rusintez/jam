describe("BoardDO versions", () => {
  it("stores, lists, and restores versions", async () => {
    const { board } = createDo();
    await board.fetch(
      putRequest("First", {
        "x-shell-user-id": "u1",
        "x-shell-user-name": "Alex",
        "x-shell-user-email": "alex@example.com",
      }),
    );
    await board.fetch(putRequest("Second"));
    const listed = await board.fetch(
      new Request("https://board.internal/versions"),
    );
    const listBody = (await listed.json()) as {
      versions: Array<{ id: string; author: { email: string } | null }>;
    };
    assert.equal(listBody.versions.length, 2);
    assert.equal(listBody.versions.at(-1)?.author?.email, "alex@example.com");
    const restored = await board.fetch(
      new Request(
        `https://board.internal/versions/${listBody.versions.at(-1)!.id}/restore`,
        { method: "POST" },
      ),
    );
    assert.equal(restored.status, 200);
    const loaded = await board.fetch(
      new Request("https://board.internal/snapshot"),
    );
    const loadedBody = (await loaded.json()) as {
      snapshot: { doc: { title: string } };
      rev: number;
    };
    assert.equal(loadedBody.snapshot.doc.title, "First");
    assert.equal(loadedBody.rev, 3);
    const manual = await board.fetch(
      new Request("https://board.internal/versions", { method: "POST" }),
    );
    assert.equal(manual.status, 201);
    const missing = await board.fetch(
      new Request("https://board.internal/versions/missing/restore", {
        method: "POST",
      }),
    );
    assert.equal(missing.status, 404);
  });
});
