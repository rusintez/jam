import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { shouldSkipCloudSave } from "../src/board/save-guard";

describe("cloud save skip guard", () => {
  it("skips an unchanged snapshot when idle", () => {
    assert.equal(shouldSkipCloudSave("a", "a", false, false), true);
  });

  it("does not skip a changed snapshot", () => {
    assert.equal(shouldSkipCloudSave("b", "a", false, false), false);
  });

  it("queues reverts while a save is in flight", () => {
    assert.equal(shouldSkipCloudSave("a", "a", true, false), false);
  });

  it("queues reverts while another snapshot is pending", () => {
    assert.equal(shouldSkipCloudSave("a", "a", false, true), false);
  });
});
