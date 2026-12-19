import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IWorkspaceHome } from "@uikit/shell-api/contracts";
import { applyAccountEventToHome } from "../src/shell/engine/home";

const home = (): IWorkspaceHome => ({
  workspace: {
    id: "w1",
    accountId: "a1",
    name: "Personal",
    slug: "personal",
  },
  role: "principal",
  projects: [],
  threads: [],
  inbox: [],
  sandboxes: [],
});

const project = {
  id: "p1",
  workspaceId: "w1",
  name: "Website",
  glyph: "folder" as const,
  color: "blue" as const,
  createdAt: 1,
};

describe("project workspace created/updated events", () => {
  it("adds and renames projects in home state without reload", () => {
    const created = applyAccountEventToHome(home(), {
      type: "project.created",
      project,
    });
    assert.equal(created.projects.length, 1);
    assert.equal(created.projects[0]?.name, "Website");
    const renamed = applyAccountEventToHome(created, {
      type: "project.updated",
      project: { ...project, name: "Marketing site" },
    });
    assert.equal(renamed.projects[0]?.name, "Marketing site");
    assert.equal(
      applyAccountEventToHome(renamed, {
        type: "project.created",
        project: { ...project, workspaceId: "other" },
      }),
      renamed,
    );
  });
});

describe("project workspace deleted events", () => {
  it("removes deleted projects and moves their threads to unfiled", () => {
    const withThread = {
      ...home(),
      projects: [project],
      threads: [
        {
          id: "t1",
          workspaceId: "w1",
          projectId: "p1",
          kind: "thread" as const,
          title: "Landing page",
          readOnly: false,
          createdBy: "u1",
          lastMessageAt: null,
          lastSummary: null,
          lastAuthorName: null,
          collaborators: [],
          createdAt: 1,
        },
      ],
    };
    const deleted = applyAccountEventToHome(withThread, {
      type: "project.deleted",
      projectId: "p1",
    });
    assert.equal(deleted.projects.length, 0);
    assert.equal(deleted.threads[0]?.projectId, null);
    assert.equal(
      applyAccountEventToHome(deleted, { type: "workspace.refresh" }),
      deleted,
    );
  });
});

describe("workspace and resource events", () => {
  it("updates the active workspace and resources live", () => {
    const updated = applyAccountEventToHome(home(), {
      type: "workspace.updated",
      workspace: {
        id: "w1",
        accountId: "a1",
        name: "Renamed",
        slug: "personal",
        imageUrl: "/api/shell/workspaces/w1/image?v=2",
      },
    });
    assert.equal(updated.workspace.name, "Renamed");
    assert.equal(
      updated.workspace.imageUrl,
      "/api/shell/workspaces/w1/image?v=2",
    );
    const resource = {
      id: "r1",
      workspaceId: "w1",
      kind: "connector" as const,
      name: "CRM",
      ownerUserId: "u1",
      createdAt: 1,
    };
    const created = applyAccountEventToHome(updated, {
      type: "resource.created",
      resource,
    });
    assert.equal(created.resources?.length, 1);
    const renamed = applyAccountEventToHome(created, {
      type: "resource.updated",
      resource: { ...resource, name: "CRM Pro" },
    });
    assert.equal(renamed.resources?.[0]?.name, "CRM Pro");
    const removed = applyAccountEventToHome(renamed, {
      type: "resource.deleted",
      resourceId: "r1",
    });
    assert.equal(removed.resources?.length, 0);
    assert.equal(
      applyAccountEventToHome(removed, {
        type: "workspace.updated",
        workspace: { ...updated.workspace, id: "w2" },
      }),
      removed,
    );
  });
});

describe("member sidebar thread visibility", () => {
  it("adds shared threads live and hides threads for non-members", () => {
    const base = {
      workspaceId: "w1",
      projectId: "p1",
      kind: "thread" as const,
      title: "Shared",
      readOnly: false,
      createdBy: "u1",
      lastMessageAt: null,
      lastSummary: null,
      lastAuthorName: null,
      createdAt: 1,
    };
    const member = { userId: "u2", isPrincipal: false };
    const shared = {
      ...base,
      id: "t1",
      collaborators: [{ userId: "u2", name: "Bob" }],
    };
    const hidden = {
      ...base,
      id: "t2",
      title: "Private",
      collaborators: [{ userId: "u1", name: "Alice" }],
    };
    const withShared = applyAccountEventToHome(
      home(),
      { type: "thread.updated", thread: shared },
      member,
    );
    assert.equal(withShared.threads.length, 1);
    const withHidden = applyAccountEventToHome(
      withShared,
      { type: "thread.updated", thread: hidden },
      member,
    );
    assert.equal(withHidden.threads.length, 1);
  });
});
