// @vitest-environment jsdom
import assert from "node:assert/strict";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import { describe, it } from "vitest";
import {
  focusProjectInSidebar,
  onFocusProject,
  onPerfStatsToggle,
  onProjectDialog,
  onSessionsDialog,
  onThreadDialog,
  openProjectDialog,
  openSessionsDialog,
  openThreadDialog,
  togglePerfStats,
} from "../src/shell/ui/ui-events";

const renameThread: IThreadSummary = {
  id: "t1",
  workspaceId: "w1",
  projectId: null,
  kind: "thread",
  title: "Thread",
  readOnly: false,
  createdBy: "u1",
  lastMessageAt: null,
  lastSummary: null,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
};

describe("shell UI command events", () => {
  it("dispatches project and sessions dialog requests", () => {
    const projectEvents: string[] = [];
    let sessions = 0;
    const stopProjects = onProjectDialog(dialog =>
      projectEvents.push(dialog.kind),
    );
    const stopSessions = onSessionsDialog(() => {
      sessions += 1;
    });
    openProjectDialog({ kind: "new" });
    openSessionsDialog();
    stopProjects();
    stopSessions();
    openProjectDialog({ kind: "new" });
    openSessionsDialog();
    assert.deepEqual(projectEvents, ["new"]);
    assert.equal(sessions, 1);
  });

  it("dispatches thread rename and archive dialog requests", () => {
    const events: string[] = [];
    const stop = onThreadDialog(dialog => events.push(dialog.kind));
    openThreadDialog({ kind: "rename", thread: renameThread });
    openThreadDialog({ kind: "archive", thread: renameThread });
    stop();
    openThreadDialog({ kind: "rename", thread: renameThread });
    assert.deepEqual(events, ["rename", "archive"]);
  });

  it("dispatches perf counter toggle requests", () => {
    let toggles = 0;
    const stop = onPerfStatsToggle(() => {
      toggles += 1;
    });
    togglePerfStats();
    stop();
    togglePerfStats();
    assert.equal(toggles, 1);
  });

  it("focuses projects in the sidebar", () => {
    const focused: string[] = [];
    const stop = onFocusProject(projectId => focused.push(projectId));
    focusProjectInSidebar("p1");
    stop();
    focusProjectInSidebar("p2");
    assert.deepEqual(focused, ["p1"]);
  });
});
