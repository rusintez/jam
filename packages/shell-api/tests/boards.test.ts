import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { zBoardSnapshot, type IBoardSnapshot } from "../src/contracts";
import { boardRoleForGrants } from "../src/boards/access";
import { applyBoardActions } from "../src/boards/commands";
import { boardOutline, boardSearch } from "../src/boards/sense";

const empty = (): IBoardSnapshot => ({
  doc: {
    version: 1,
    title: "Launch plan",
    objects: {},
    connectors: [],
    sizes: {},
    order: [],
  },
  positions: {},
});

describe("board tenancy roles", () => {
  it("gives principals owner access regardless of links", () => {
    assert.equal(boardRoleForGrants(true, []), "owner");
  });

  it("denies members with no link to the board", () => {
    assert.equal(boardRoleForGrants(false, []), null);
  });

  it("makes read-only threads and read links viewer-only", () => {
    assert.equal(
      boardRoleForGrants(false, [{ write: true, readOnly: true }]),
      "viewer",
    );
    assert.equal(
      boardRoleForGrants(false, [{ write: false, readOnly: false }]),
      "viewer",
    );
  });

  it("makes any writable link on an editable thread editor", () => {
    assert.equal(
      boardRoleForGrants(false, [
        { write: false, readOnly: false },
        { write: true, readOnly: false },
      ]),
      "editor",
    );
  });
});

describe("board agent actions", () => {
  it("adds objects, connectors, styles and title, then validates the snapshot", () => {
    const result = applyBoardActions(empty(), [
      {
        type: "add_sticky",
        id: "o1",
        text: "Kickoff",
        x: 40,
        y: 60,
      },
      {
        type: "add_shape",
        id: "o2",
        kind: "rect",
        text: "Build",
        x: 300,
        y: 60,
      },
      {
        type: "add_connector",
        fromId: "o1",
        toId: "o2",
        label: "then",
      },
      {
        type: "set_style",
        objectIds: ["o1"],
        color: "#fee2e2",
        align: "center",
      },
      { type: "move_object", objectId: "o2", x: 320, y: 80 },
      { type: "set_title", title: "Launch v2" },
    ]);
    assert.equal(result.snapshot.doc.title, "Launch v2");
    assert.deepEqual(result.snapshot.doc.order, ["o1", "o2"]);
    assert.equal(result.snapshot.positions.o2?.x, 320);
    assert.equal(result.snapshot.doc.objects.o1?.color, "#fee2e2");
    assert.equal(result.snapshot.doc.connectors.length, 1);
    assert.equal(result.snapshot.doc.connectors[0]?.label, "then");
    assert.equal(zBoardSnapshot.safeParse(result.snapshot).success, true);
    assert.equal(result.applied.length, 6);
  });
});

describe("board agent action safety", () => {
  it("removes connector references when deleting an object", () => {
    const withConnector = applyBoardActions(empty(), [
      { type: "add_sticky", id: "o1", text: "A", x: 0, y: 0 },
      { type: "add_sticky", id: "o2", text: "B", x: 200, y: 0 },
      { type: "add_connector", fromId: "o1", toId: "o2" },
    ]).snapshot;
    const removed = applyBoardActions(withConnector, [
      { type: "delete_object", objectId: "o2" },
    ]);
    assert.deepEqual(removed.snapshot.doc.order, ["o1"]);
    assert.equal(removed.snapshot.doc.connectors.length, 0);
    assert.equal(zBoardSnapshot.safeParse(removed.snapshot).success, true);
  });

  it("rejects actions that reference missing objects or connectors", () => {
    assert.throws(
      () =>
        applyBoardActions(empty(), [
          { type: "update_text", objectId: "missing", text: "x" },
        ]),
      /not found/,
    );
    assert.throws(
      () =>
        applyBoardActions(empty(), [
          {
            type: "add_connector",
            fromId: "o1",
            toId: "o2",
          },
        ]),
      /endpoints must exist/,
    );
  });
});

describe("board snapshot validation", () => {
  it("rejects invalid snapshots with duplicate order", () => {
    const duplicate = {
      doc: {
        version: 1 as const,
        title: "Bad",
        objects: {
          o1: { id: "o1", kind: "sticky" as const, text: "", color: "#fff" },
        },
        connectors: [],
        sizes: { o1: { width: 100, height: 100 } },
        order: ["o1", "o1"],
      },
      positions: { o1: { x: 0, y: 0 } },
    };
    assert.equal(zBoardSnapshot.safeParse(duplicate).success, false);
  });
});

describe("board outline and search", () => {
  const snapshot = applyBoardActions(empty(), [
    { type: "add_sticky", id: "o1", text: "Customer interview", x: 0, y: 0 },
    { type: "add_sticky", id: "o2", text: "Ship beta", x: 200, y: 0 },
    { type: "add_connector", fromId: "o1", toId: "o2" },
  ]).snapshot;

  it("summarizes objects and connectors for agent context", () => {
    const outline = boardOutline(snapshot, 1);
    assert.equal(outline.objectCount, 2);
    assert.equal(outline.objects.length, 1);
    assert.equal(outline.connectors.length, 1);
    assert.equal(outline.truncated, true);
  });

  it("searches object text", () => {
    const matches = boardSearch(snapshot, "Ship");
    assert.equal(matches.count, 1);
    assert.equal(matches.matches[0]?.id, "o2");
  });
});
