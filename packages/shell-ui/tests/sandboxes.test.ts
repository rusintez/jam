import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  defaultSandboxIds,
  sandboxRoleLabel,
  sandboxStatusLabel,
  sandboxToolLabel,
  toggleSandboxId,
} from "../src/shell/engine/sandboxes";

describe("sandbox UI helpers", () => {
  it("normalizes sandbox status labels", () => {
    assert.equal(sandboxStatusLabel("running"), "Ready");
    assert.equal(sandboxStatusLabel("warm"), "Ready");
    assert.equal(sandboxStatusLabel("cold"), "Idle");
    assert.equal(sandboxStatusLabel("creating"), "Starting");
    assert.equal(sandboxStatusLabel("failed"), "Unavailable");
    assert.equal(sandboxStatusLabel(undefined), "Idle");
  });

  it("selects default sandboxes and toggles selection", () => {
    const sandboxes = [
      { id: "a", name: "A", isDefault: false, status: "cold" },
      { id: "b", name: "B", isDefault: true, status: "cold" },
    ];
    assert.deepEqual(defaultSandboxIds(sandboxes), ["b"]);
    assert.deepEqual(defaultSandboxIds([]), []);
    assert.deepEqual(toggleSandboxId(["b"], "a"), ["b", "a"]);
    assert.deepEqual(toggleSandboxId(["a", "b"], "a"), ["b"]);
    assert.equal(
      sandboxRoleLabel({ isDefault: true }),
      "Default workspace sandbox",
    );
    assert.equal(sandboxRoleLabel({}), "Workspace sandbox");
    assert.equal(sandboxToolLabel("sandbox_exec"), "Run command in sandbox");
    assert.equal(sandboxToolLabel("web_search"), "Search the web");
    assert.equal(sandboxToolLabel("web_fetch"), "Fetch web page");
    assert.equal(sandboxToolLabel("other"), "other");
  });
});
