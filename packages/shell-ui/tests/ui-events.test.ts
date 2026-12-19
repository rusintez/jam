// @vitest-environment jsdom
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  onProjectDialog,
  onSessionsDialog,
  openProjectDialog,
  openSessionsDialog,
} from "../src/shell/ui/ui-events";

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
});
