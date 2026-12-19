import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  legacyDeepLinkPath,
  parseShellRoute,
  removeStudioSearch,
  workspaceCosPath,
  workspaceDrivePath,
  workspaceInboxPath,
  workspaceLibraryPath,
  workspacePathForNav,
  workspaceSettingsPath,
  workspaceThreadPath,
  threadPermalink,
} from "../src/shell/engine/routes";

describe("shell route builders", () => {
  it("builds workspace, section, and thread paths", () => {
    assert.equal(workspaceInboxPath("w 1"), "/w/w%201/inbox");
    assert.equal(workspaceCosPath("w1"), "/w/w1/cos");
    assert.equal(workspaceLibraryPath("w1"), "/w/w1/library");
    assert.equal(workspaceDrivePath("w1"), "/w/w1/drive");
    assert.equal(workspaceSettingsPath("w1"), "/w/w1/settings");
    assert.equal(workspacePathForNav("w1", "cos"), "/w/w1/cos");
    assert.equal(workspacePathForNav("w1", "drive"), "/w/w1/drive");
    assert.equal(
      workspaceThreadPath("w1", "t1", { artifactId: "a1" }),
      "/w/w1/threads/t1?artifact=a1",
    );
    assert.equal(
      workspaceThreadPath("w1", "t1", { studio: true }),
      "/w/w1/threads/t1?studio=1",
    );
    assert.equal(workspaceThreadPath("w1", "t1"), "/w/w1/threads/t1");
    assert.equal(
      threadPermalink("https://breezy.zsx.app/", "w1", "t1"),
      "https://breezy.zsx.app/w/w1/threads/t1",
    );
  });
});

describe("shell route parsing", () => {
  it("parses workspace sections and studio query state", () => {
    assert.equal(parseShellRoute("/")?.workspaceId, undefined);
    assert.deepEqual(parseShellRoute("/w/w1"), {
      workspaceId: "w1",
      view: "inbox",
      threadId: null,
      studioOpen: false,
      studioArtifactId: null,
    });
    assert.equal(parseShellRoute("/w/w1/cos", "?studio=1")?.studioOpen, true);
    assert.equal(parseShellRoute("/w/w1/library")?.view, "library");
    assert.equal(parseShellRoute("/w/w1/drive")?.view, "drive");
    const thread = parseShellRoute("/w/w1/threads/t1", "?artifact=a1");
    assert.equal(thread?.view, "thread");
    assert.equal(thread?.threadId, "t1");
    assert.equal(thread?.studioArtifactId, "a1");
    assert.equal(parseShellRoute("/w/w1/unknown"), null);
    assert.equal(parseShellRoute("/invite/tok"), null);
  });

  it("parses workspace settings routes", () => {
    assert.equal(parseShellRoute("/w/w1/settings")?.view, "settings");
    assert.equal(parseShellRoute("/w/w1/settings")?.threadId, null);
  });

  it("handles legacy deep links and studio query removal", () => {
    assert.equal(
      legacyDeepLinkPath("?workspace=w2&thread=t9", "w1"),
      "/w/w2/threads/t9",
    );
    assert.equal(legacyDeepLinkPath("", "w1"), "/w/w1/inbox");
    assert.equal(removeStudioSearch("?artifact=a1&studio=1"), "");
    assert.equal(removeStudioSearch("?studio=1&foo=bar"), "?foo=bar");
  });
});
