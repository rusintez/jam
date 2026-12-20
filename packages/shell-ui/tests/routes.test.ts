import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  legacyDeepLinkPath,
  parseShellRoute,
  removeStudioSearch,
  accountCosPath,
  accountDrivePath,
  accountInboxPath,
  accountLibraryPath,
  accountPathForNav,
  accountSettingsPath,
  accountThreadPath,
  accountThreadSettingsPath,
  googleAuthStartPath,
  threadPermalink,
} from "../src/shell/engine/routes";

describe("shell route builders", () => {
  it("builds account, section, and thread paths", () => {
    assert.equal(accountInboxPath("a 1"), "/a/a%201/inbox");
    assert.equal(accountCosPath("a1"), "/a/a1/cos");
    assert.equal(accountLibraryPath("a1"), "/a/a1/library");
    assert.equal(accountDrivePath("a1"), "/a/a1/drive");
    assert.equal(accountSettingsPath("a1"), "/a/a1/settings");
    assert.equal(accountPathForNav("a1", "cos"), "/a/a1/cos");
    assert.equal(accountPathForNav("a1", "drive"), "/a/a1/drive");
    assert.equal(
      accountThreadPath("a1", "t1", { artifactId: "a1" }),
      "/a/a1/threads/t1?artifact=a1",
    );
    assert.equal(
      accountThreadPath("a1", "t1", { studio: true }),
      "/a/a1/threads/t1?studio=1",
    );
    assert.equal(accountThreadPath("a1", "t1"), "/a/a1/threads/t1");
    assert.equal(
      accountThreadSettingsPath("a1", "t1"),
      "/a/a1/threads/t1/settings",
    );
    assert.equal(
      threadPermalink("https://breezy.zsx.app/", "a1", "t1"),
      "https://breezy.zsx.app/a/a1/threads/t1",
    );
  });

  it("preserves notification deep links through Google sign-in", () => {
    const deepLink = "/a/ws-2/threads/t1?studio=1&artifact=art-1&comment=c-1";
    assert.equal(
      googleAuthStartPath(
        "/a/ws-2/threads/t1",
        "?studio=1&artifact=art-1&comment=c-1",
      ),
      `/api/auth/google/start?next=${encodeURIComponent(deepLink)}`,
    );
    assert.equal(
      googleAuthStartPath("/invite/tok", ""),
      `/api/auth/google/start?next=${encodeURIComponent("/invite/tok")}`,
    );
    assert.equal(
      googleAuthStartPath("/api/shell/me", "?x=1"),
      "/api/auth/google/start?next=%2F",
    );
  });
});

describe("shell route parsing", () => {
  it("parses account sections and studio query state", () => {
    assert.equal(parseShellRoute("/")?.accountId, undefined);
    assert.deepEqual(parseShellRoute("/a/a1"), {
      accountId: "a1",
      view: "inbox",
      threadId: null,
      studioOpen: false,
      studioArtifactId: null,
      studioBoardId: null,
    });
    assert.equal(parseShellRoute("/a/a1/cos", "?studio=1")?.studioOpen, true);
    assert.equal(parseShellRoute("/a/a1/library")?.view, "library");
    assert.equal(parseShellRoute("/a/a1/drive")?.view, "drive");
    const thread = parseShellRoute("/a/a1/threads/t1", "?artifact=a1");
    assert.equal(thread?.view, "thread");
    assert.equal(thread?.threadId, "t1");
    assert.equal(thread?.studioArtifactId, "a1");
    assert.equal(parseShellRoute("/a/a1/unknown"), null);
    assert.equal(parseShellRoute("/w/a1/unknown"), null);
    assert.equal(parseShellRoute("/invite/tok"), null);
  });
});

describe("shell board routes", () => {
  it("parses board studio query state and paths", () => {
    const board = parseShellRoute("/a/a1/threads/t1", "?board=b1");
    assert.equal(board?.studioOpen, true);
    assert.equal(board?.studioBoardId, "b1");
    assert.equal(board?.studioArtifactId, null);
    assert.equal(
      accountThreadPath("a1", "t1", { boardId: "b1" }),
      "/a/a1/threads/t1?board=b1",
    );
  });
});

describe("shell settings and legacy routes", () => {
  it("parses account and thread settings routes", () => {
    assert.equal(parseShellRoute("/a/a1/settings")?.view, "settings");
    assert.equal(parseShellRoute("/a/a1/settings")?.threadId, null);
    assert.equal(
      parseShellRoute("/a/a1/threads/t1/settings")?.view,
      "thread-settings",
    );
    assert.equal(parseShellRoute("/a/a1/threads/t1/settings")?.threadId, "t1");
  });

  it("handles legacy deep links and studio query removal", () => {
    assert.equal(
      legacyDeepLinkPath("?account=a2&thread=t9", "a1"),
      "/a/a2/threads/t9",
    );
    assert.equal(
      legacyDeepLinkPath("?workspace=a2&thread=t9", "a1"),
      "/a/a2/threads/t9",
    );
    assert.equal(legacyDeepLinkPath("", "a1"), "/a/a1/inbox");
    assert.equal(removeStudioSearch("?artifact=a1&studio=1"), "");
    assert.equal(removeStudioSearch("?artifact=a1&comment=c1&studio=1"), "");
    assert.equal(removeStudioSearch("?studio=1&foo=bar"), "?foo=bar");
  });
});
