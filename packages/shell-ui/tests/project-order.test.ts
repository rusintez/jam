import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IWorkspaceHome } from "@uikit/shell-api/contracts";
import {
  applyProjectOrder,
  moveProjectId,
  reorderProjectIds,
  sameProjectOrder,
} from "../src/shell/engine/project-order";
import { applyAccountEventToHome } from "../src/shell/engine/home";

const ids = ["p1", "p2", "p3"];

const home = (): IWorkspaceHome => ({
  workspace: {
    id: "w1",
    accountId: "a1",
    name: "Personal",
    slug: "personal",
  },
  role: "principal",
  projects: ids.map((id, index) => ({
    id,
    workspaceId: "w1",
    name: `P${index}`,
    glyph: "folder" as const,
    color: "gray" as const,
    createdAt: index,
  })),
  threads: [],
  inbox: [],
  sandboxes: [],
});

describe("reorderProjectIds", () => {
  it("moves a project before or after a target", () => {
    assert.deepEqual(reorderProjectIds(ids, "p3", "p1", "before"), [
      "p3",
      "p1",
      "p2",
    ]);
    assert.deepEqual(reorderProjectIds(ids, "p1", "p3", "after"), [
      "p2",
      "p3",
      "p1",
    ]);
    assert.deepEqual(reorderProjectIds(ids, "p2", "p3", "after"), [
      "p1",
      "p3",
      "p2",
    ]);
  });

  it("leaves the order untouched for self or unknown ids", () => {
    assert.deepEqual(reorderProjectIds(ids, "p2", "p2", "before"), ids);
    assert.deepEqual(reorderProjectIds(ids, "p9", "p1", "before"), ids);
    assert.deepEqual(reorderProjectIds(ids, "p1", "p9", "after"), ids);
  });
});

describe("moveProjectId", () => {
  it("swaps with the neighbour and clamps at the edges", () => {
    assert.deepEqual(moveProjectId(ids, "p2", -1), ["p2", "p1", "p3"]);
    assert.deepEqual(moveProjectId(ids, "p2", 1), ["p1", "p3", "p2"]);
    assert.deepEqual(moveProjectId(ids, "p1", -1), ids);
    assert.deepEqual(moveProjectId(ids, "p3", 1), ids);
    assert.deepEqual(moveProjectId(ids, "p9", 1), ids);
  });
});

describe("applyProjectOrder", () => {
  const projects = ids.map((id, index) => ({ id, name: `P${index}` }));

  it("orders known projects and keeps omitted ones at the end", () => {
    assert.deepEqual(
      applyProjectOrder(projects, ["p3", "p1"]).map(project => project.id),
      ["p3", "p1", "p2"],
    );
    assert.deepEqual(
      applyProjectOrder(projects, ["p9", "p2"]).map(project => project.id),
      ["p2", "p1", "p3"],
    );
  });

  it("detects when the order is unchanged", () => {
    assert.equal(sameProjectOrder(projects, ids), true);
    assert.equal(sameProjectOrder(projects, ["p2", "p1", "p3"]), false);
  });
});

describe("project.reordered workspace events", () => {
  it("reorders projects in home state", () => {
    const next = applyAccountEventToHome(home(), {
      type: "project.reordered",
      workspaceId: "w1",
      projectIds: ["p3", "p1", "p2"],
    });
    assert.deepEqual(
      next.projects.map(project => project.id),
      ["p3", "p1", "p2"],
    );
  });

  it("ignores reorder events from other workspaces", () => {
    const before = home();
    const next = applyAccountEventToHome(before, {
      type: "project.reordered",
      workspaceId: "w2",
      projectIds: ["p3", "p1", "p2"],
    });
    assert.equal(next, before);
  });
});
