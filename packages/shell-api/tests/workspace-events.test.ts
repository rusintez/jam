import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { zAccountEvent, zThreadEvent, zWorkspaceEvent } from "../src/contracts";

describe("workspace event contracts", () => {
  it("parses project lifecycle and refresh events", () => {
    const project = {
      id: "p1",
      workspaceId: "w1",
      name: "Website",
      glyph: "folder",
      color: "gray",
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
      zWorkspaceEvent.parse({
        type: "project.reordered",
        workspaceId: "w1",
        projectIds: ["p2", "p1"],
      }).type,
      "project.reordered",
    );
    assert.equal(
      zWorkspaceEvent.parse({ type: "workspace.refresh" }).type,
      "workspace.refresh",
    );
  });
});

describe("workspace and resource event contracts", () => {
  it("parses workspace and resource events", () => {
    assert.equal(
      zWorkspaceEvent.parse({
        type: "workspace.updated",
        workspace: {
          id: "w1",
          accountId: "a1",
          name: "General",
          slug: "general",
        },
      }).type,
      "workspace.updated",
    );
    const resource = {
      id: "r1",
      workspaceId: "w1",
      kind: "connector",
      name: "CRM",
      ownerUserId: "u1",
      createdAt: 1,
    };
    assert.equal(
      zWorkspaceEvent.parse({ type: "resource.created", resource }).type,
      "resource.created",
    );
    assert.equal(
      zWorkspaceEvent.parse({ type: "resource.updated", resource }).type,
      "resource.updated",
    );
    assert.equal(
      zWorkspaceEvent.parse({ type: "resource.deleted", resourceId: "r1" })
        .type,
      "resource.deleted",
    );
    assert.equal(
      zWorkspaceEvent.parse({ type: "workspace.deleted", workspaceId: "w1" })
        .type,
      "workspace.deleted",
    );
  });
});

describe("share and account event contracts", () => {
  it("parses share events", () => {
    assert.equal(
      zWorkspaceEvent.parse({
        type: "invite.created",
        inviteId: "i1",
        threadId: "t1",
        kind: "link",
        expiresAt: 100,
      }).type,
      "invite.created",
    );
    assert.equal(
      zWorkspaceEvent.parse({ type: "invite.revoked", inviteId: "i1" }).type,
      "invite.revoked",
    );
  });

  it("parses team, account, and thread resource events", () => {
    assert.equal(
      zWorkspaceEvent.parse({ type: "team.changed" }).type,
      "team.changed",
    );
    assert.equal(
      zAccountEvent.parse({ type: "account.refresh" }).type,
      "account.refresh",
    );
    assert.equal(
      zThreadEvent.parse({
        seq: 1,
        type: "thread.resources.updated",
        resourceLinks: [],
      }).type,
      "thread.resources.updated",
    );
  });
});
