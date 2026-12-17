import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { zWorkspaceEvent } from "../src/contracts";

describe("workspace event contracts", () => {
  it("parses project lifecycle and refresh events", () => {
    const project = {
      id: "p1",
      workspaceId: "w1",
      name: "Website",
      createdAt: 1,
    };
    assert.equal(
      zWorkspaceEvent.parse({ type: "project.created", project }).type,
      "project.created",
    );
    assert.equal(
      zWorkspaceEvent.parse({ type: "project.updated", project }).type,
      "project.updated",
    );
    assert.equal(
      zWorkspaceEvent.parse({ type: "project.deleted", projectId: "p1" }).type,
      "project.deleted",
    );
    assert.equal(
      zWorkspaceEvent.parse({ type: "workspace.refresh" }).type,
      "workspace.refresh",
    );
  });
});
