import { zBoardSnapshot } from "../src/contracts";
  boardDelta,
import { boardTemplateSnapshot } from "../src/boards/templates";
const deltaFixture = () => {
  const previous = applyBoardActions(empty(), [
    { type: "add_sticky", id: "o1", text: "Old", x: 0, y: 0 },
    { type: "add_sticky", id: "o2", text: "Remove", x: 200, y: 0 },
    { type: "add_connector", fromId: "o1", toId: "o2" },
  ]).snapshot;
  const current = applyBoardActions(previous, [
    { type: "update_text", objectId: "o1", text: "New" },
    { type: "add_sticky", id: "o3", text: "Added", x: 400, y: 0 },
    { type: "delete_object", objectId: "o2" },
    { type: "set_title", title: "Changed" },
  ]).snapshot;
  return { previous, current };
};

describe("board delta context", () => {
  it("reports unchanged, added, updated, and deleted board data", () => {
    const { previous, current } = deltaFixture();
    assert.equal(boardDelta(previous, previous).changed, false);
    const delta = boardDelta(previous, current);
    assert.equal(delta.changed, true);
    assert.deepEqual(delta.titleChanged, {
      from: "Launch plan",
      to: "Changed",
    });
    assert.equal(delta.objects.added[0]?.id, "o3");
    assert.equal(delta.objects.updated[0]?.id, "o1");
    assert.deepEqual(delta.objects.deleted, ["o2"]);
    assert.equal(delta.connectors.deleted.length, 1);
    assert.equal(delta.groupsChanged, false);
  });
});

describe("board delta rendering", () => {
  it("renders full, unchanged, and delta contexts", () => {
    const { previous, current } = deltaFixture();
    const full = renderBoardContext([
      { id: "b1", title: "Board", snapshot: previous, rev: 1 },
    ]);
    assert.match(full ?? "", /Board b1/);
    const unchanged = renderBoardContext([
      {
        id: "b1",
        title: "Board",
        snapshot: previous,
        previous,
        rev: 1,
      },
    ]);
    assert.match(unchanged ?? "", /unchanged/);
    const changed = renderBoardContext([
      {
        id: "b1",
        title: "Board",
        snapshot: current,
        previous,
        rev: 2,
      },
    ]);
    assert.match(changed ?? "", /changes since last turn/);
    assert.match(changed ?? "", /o3/);
  });
});

describe("board templates", () => {
  it("builds valid starter snapshots", () => {
    assert.equal(boardTemplateSnapshot("Blank", "blank").doc.order.length, 0);
    for (const template of ["brainstorm", "kanban", "retro"] as const) {
      const snapshot = boardTemplateSnapshot("Launch", template);
      assert.equal(zBoardSnapshot.safeParse(snapshot).success, true);
      assert.equal(snapshot.doc.title, "Launch");
      assert.equal(snapshot.doc.order.length > 0, true);
    }
  });
});
