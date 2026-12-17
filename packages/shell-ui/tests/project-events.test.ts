import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IWorkspaceHome } from "@uikit/shell-api/contracts";
import { applyWorkspaceEventToHome } from "../src/shell/engine/home";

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
  createdAt: 1,
};

describe("project workspace created/updated events", () => {
  it("adds and renames projects in home state without reload", () => {
    const created = applyWorkspaceEventToHome(home(), {
      type: "project.created",
      project,
    });
    assert.equal(created.projects.length, 1);
    assert.equal(created.projects[0]?.name, "Website");
    const renamed = applyWorkspaceEventToHome(created, {
      type: "project.updated",
      project: { ...project, name: "Marketing site" },
    });
    assert.equal(renamed.projects[0]?.name, "Marketing site");
    assert.equal(
      applyWorkspaceEventToHome(renamed, {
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
    const deleted = applyWorkspaceEventToHome(withThread, {
      type: "project.deleted",
      projectId: "p1",
    });
    assert.equal(deleted.projects.length, 0);
    assert.equal(deleted.threads[0]?.projectId, null);
    assert.equal(
      applyWorkspaceEventToHome(deleted, { type: "workspace.refresh" }),
      deleted,
    );
  });
});
