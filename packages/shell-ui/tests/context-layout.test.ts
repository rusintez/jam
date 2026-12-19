import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IThreadResourceLink } from "@uikit/shell-api/contracts";
import {
  availableWorkspaceSandboxes,
  clampContextWidth,
  CONTEXT_DEFAULT_WIDTH,
  CONTEXT_MAX_WIDTH,
  CONTEXT_MIN_WIDTH,
  contextResourceKindLabel,
  parseContextWidth,
  splitThreadResourceLinks,
} from "../src/shell/engine/context";

describe("context panel sizing", () => {
  it("clamps widths to the allowed range", () => {
    assert.equal(clampContextWidth(200), CONTEXT_MIN_WIDTH);
    assert.equal(clampContextWidth(320.6), 321);
    assert.equal(clampContextWidth(999), CONTEXT_MAX_WIDTH);
    assert.equal(clampContextWidth(Number.NaN), CONTEXT_DEFAULT_WIDTH);
  });

  it("parses stored widths with defaults", () => {
    assert.equal(parseContextWidth(null), CONTEXT_DEFAULT_WIDTH);
    assert.equal(parseContextWidth(""), CONTEXT_DEFAULT_WIDTH);
    assert.equal(parseContextWidth("nope"), CONTEXT_DEFAULT_WIDTH);
    assert.equal(parseContextWidth("0"), CONTEXT_DEFAULT_WIDTH);
    assert.equal(parseContextWidth("330"), 330);
    assert.equal(parseContextWidth("999"), CONTEXT_MAX_WIDTH);
  });
});

const link = (
  resourceId: string,
  kind: IThreadResourceLink["kind"],
): IThreadResourceLink => ({
  threadId: "t1",
  resourceId,
  kind,
  name: resourceId,
  addedBy: "u1",
  access: { inspect: true, use: true, write: true },
});

describe("context panel resource grouping", () => {
  it("separates workspaces from assets", () => {
    const split = splitThreadResourceLinks([
      link("ws-1", "sandbox"),
      link("res-1", "skill"),
      link("site-1", "site"),
      link("ws-2", "sandbox"),
    ]);
    assert.deepEqual(
      split.workspaces.map(item => item.resourceId),
      ["ws-1", "ws-2"],
    );
    assert.deepEqual(
      split.assets.map(item => item.resourceId),
      ["res-1", "site-1"],
    );
  });

  it("labels resource kinds for asset rows", () => {
    assert.equal(contextResourceKindLabel("jam_board"), "Board");
    assert.equal(contextResourceKindLabel("skill"), "Skill");
    assert.equal(contextResourceKindLabel("custom_kind"), "custom kind");
  });

  it("lists workspace sandboxes not already linked to the thread", () => {
    const available = availableWorkspaceSandboxes(
      [link("ws-1", "sandbox")],
      [
        { id: "ws-1", name: "One", isDefault: true, status: "cold" },
        { id: "ws-2", name: "Two", isDefault: false, status: "running" },
      ],
    );
    assert.deepEqual(
      available.map(item => item.id),
      ["ws-2"],
    );
  });
});
