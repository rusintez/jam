import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { zBoardSnapshot } from "../src/contracts";
import type { IBoardSnapshot } from "../src/contracts";
import { parseBoardLinkGrant } from "../src/boards/access";
import { applyBoardActions } from "../src/boards/commands";
import {
  boardDelta,
  boardOutline,
  boardRead,
  boardSearch,
  renderBoardContext,
} from "../src/boards/sense";
import { boardTemplateSnapshot } from "../src/boards/templates";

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

const buildSnapshot = () =>
  applyBoardActions(empty(), [
    { type: "add_text", id: "t1", text: "Title", x: 1, y: 2 },
    {
      type: "add_shape",
      id: "s1",
      kind: "ellipse",
      x: 30,
      y: 40,
      width: 120,
      height: 80,
      color: "#fff",
    },
    { type: "update_text", objectId: "t1", text: "Updated" },
    {
      type: "resize_object",
      objectId: "s1",
      width: 140,
      height: 90,
      x: 35,
      y: 45,
    },
    {
      type: "set_style",
      objectIds: ["t1"],
      align: "right",
      fontSize: "l",
    },
    {
      type: "add_connector",
      fromId: "t1",
      toId: "s1",
      fromSide: "n",
      toSide: "s",
      join: "curve",
      label: "links",
    },
    { type: "group_objects", objectIds: ["t1", "s1"] },
  ]).snapshot;

describe("board action coverage", () => {
  it("supports text, resize, and style changes", () => {
    const next = buildSnapshot();
    assert.equal(next.doc.objects.t1?.text, "Updated");
    assert.equal(next.doc.sizes.s1?.width, 140);
    assert.equal(next.positions.s1?.x, 35);
    assert.equal(next.doc.objects.t1?.fontSize, "l");
    assert.equal(next.doc.objects.t1?.align, "right");
  });

  it("supports connectors and groups", () => {
    const next = buildSnapshot();
    assert.equal(next.doc.connectors[0]?.join, "curve");
    assert.equal(next.doc.groups?.[0]?.objectIds.length, 2);
  });
});

describe("board action mutations", () => {
  it("updates connectors, resizes, and deletes grouped objects", () => {
    const next = buildSnapshot();
    const connectorId = next.doc.connectors[0]!.id;
    const updated = applyBoardActions(next, [
      {
        type: "update_connector",
        connectorId,
        label: "renamed",
        join: "elbow",
        start: "arrow",
        end: "circle",
      },
      { type: "resize_object", objectId: "s1", width: 100, height: 70 },
      { type: "delete_connector", connectorId },
      { type: "delete_object", objectId: "s1" },
    ]).snapshot;
    assert.equal(updated.doc.connectors.length, 0);
    assert.deepEqual(updated.doc.groups?.[0]?.objectIds, ["t1"]);
    assert.equal(updated.doc.order.length, 1);
  });
});

describe("board action safety", () => {
  it("rejects duplicate ids and invalid references", () => {
    const seeded = applyBoardActions(empty(), [
      { type: "add_sticky", id: "o1", text: "A", x: 0, y: 0 },
    ]).snapshot;
    assert.throws(
      () =>
        applyBoardActions(seeded, [
          { type: "add_sticky", id: "o1", text: "B", x: 0, y: 0 },
        ]),
      /already exists/,
    );
    assert.throws(
      () =>
        applyBoardActions(seeded, [
          {
            type: "update_connector",
            connectorId: "missing",
            label: "x",
          },
        ]),
      /Connector missing not found/,
    );
    assert.throws(
      () =>
        applyBoardActions(seeded, [
          { type: "group_objects", objectIds: ["o1", "missing"] },
        ]),
      /not found/,
    );
  });
});

describe("board sense and link grant parsing", () => {
  it("parses link grants defensively", () => {
    assert.deepEqual(parseBoardLinkGrant('{"write":true}'), {
      write: true,
      readOnly: false,
    });
    assert.deepEqual(parseBoardLinkGrant("not-json"), {
      write: false,
      readOnly: false,
    });
  });

  it("reads whole boards and selected object ids", () => {
    const snapshot = applyBoardActions(empty(), [
      { type: "add_sticky", id: "o1", text: "First", x: 1, y: 2 },
      { type: "add_sticky", id: "o2", text: "Second", x: 3, y: 4 },
      { type: "add_connector", fromId: "o1", toId: "o2" },
    ]).snapshot;
    const selected = boardRead(snapshot, ["missing", "o1"]);
    assert.equal(selected.objects.length, 1);
    assert.equal(selected.connectors.length, 1);
    const all = boardRead(snapshot);
    assert.equal(all.objects.length, 2);
    assert.equal(boardSearch(snapshot, "o", 1).matches.length, 1);
    assert.match(
      renderBoardContext([{ id: "b1", title: "Board", snapshot }]) ?? "",
      /o1/,
    );
    assert.equal(renderBoardContext([]), undefined);
    const outline = boardOutline(snapshot, 10);
    assert.equal(outline.groupCount, 0);
    assert.equal(outline.truncated, false);
  });
});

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
