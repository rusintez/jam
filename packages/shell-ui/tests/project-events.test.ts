import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  IInboxRow,
  IResource,
  IThreadSummary,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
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

const threadSummary = (
  patch: Partial<IThreadSummary> = {},
): IThreadSummary => ({
  id: "t1",
  workspaceId: "w1",
  projectId: "p1",
  kind: "thread",
  title: "Landing page",
  readOnly: false,
  createdBy: "u1",
  lastMessageAt: 2,
  lastSummary: "Hi",
  lastAuthorName: "Ada",
  collaborators: [],
  createdAt: 1,
  ...patch,
});

const inboxRow = (patch: Partial<IInboxRow> = {}): IInboxRow => ({
  threadId: "t1",
  workspaceId: "w1",
  threadTitle: "Landing page",
  readOnly: false,
  lastMessageAt: 2,
  lastSummary: "Hi",
  lastAuthorName: "Ada",
  ...patch,
});

const resource: IResource = {
  id: "r1",
  workspaceId: "w1",
  kind: "connector",
  name: "CRM",
  ownerUserId: "u1",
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

  it("removes archived projects, their threads, and inbox rows", () => {
    const base = {
      ...home(),
      projects: [project],
      threads: [threadSummary()],
      inbox: [inboxRow()],
    };
    const archived = applyAccountEventToHome(base, {
      type: "project.updated",
      project: { ...project, archivedAt: 3 },
    });
    assert.deepEqual(archived.projects, []);
    assert.deepEqual(archived.threads, []);
    assert.deepEqual(archived.inbox, []);
  });
});

describe("project workspace deleted events", () => {
  it("removes deleted projects and moves their threads to unfiled", () => {
    const base = {
      ...home(),
      projects: [project],
      threads: [
        threadSummary({
          lastMessageAt: null,
          lastSummary: null,
          lastAuthorName: null,
        }),
      ],
    };
    const deleted = applyAccountEventToHome(base, {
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

describe("workspace updated events", () => {
  it("updates the active workspace and ignores other workspaces", () => {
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
    assert.equal(
      applyAccountEventToHome(updated, {
        type: "workspace.updated",
        workspace: { ...updated.workspace, id: "w2" },
      }),
      updated,
    );
  });
});

describe("resource events", () => {
  it("creates, updates, archives, restores, and removes resources live", () => {
    const created = applyAccountEventToHome(home(), {
      type: "resource.created",
      resource,
    });
    assert.equal(created.resources?.length, 1);
    const renamed = applyAccountEventToHome(created, {
      type: "resource.updated",
      resource: { ...resource, name: "CRM Pro" },
    });
    assert.equal(renamed.resources?.[0]?.name, "CRM Pro");
    const archived = applyAccountEventToHome(renamed, {
      type: "resource.updated",
      resource: { ...resource, archivedAt: 2 },
    });
    assert.equal(archived.resources?.length, 0);
    const restored = applyAccountEventToHome(archived, {
      type: "resource.updated",
      resource,
    });
    assert.equal(restored.resources?.length, 1);
    const removed = applyAccountEventToHome(restored, {
      type: "resource.deleted",
      resourceId: "r1",
    });
    assert.equal(removed.resources?.length, 0);
  });
});

describe("member sidebar thread visibility", () => {
  it("adds shared threads live and hides threads for non-members", () => {
    const base = {
      ...threadSummary({
        title: "Shared",
        lastMessageAt: null,
        lastSummary: null,
        lastAuthorName: null,
      }),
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
    const archived = applyAccountEventToHome(withShared, {
      type: "thread.updated",
      thread: { ...shared, archivedAt: 2 },
    });
    assert.equal(archived.threads.length, 0);
  });
});
