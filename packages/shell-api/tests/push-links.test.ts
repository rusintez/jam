import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  pushArtifactCommentPath,
  pushInboxPath,
  pushThreadPath,
} from "../src/push/links";

describe("push notification deep links", () => {
  it("targets the workspace inbox and encoded thread routes", () => {
    assert.equal(pushInboxPath("ws 1"), "/a/ws%201/inbox");
    assert.equal(
      pushThreadPath("ws 1", "thread/2"),
      "/a/ws%201/threads/thread%2F2",
    );
  });

  it("includes the Studio artifact, version, and comment query", () => {
    assert.equal(
      pushArtifactCommentPath({
        workspaceId: "ws-1",
        threadId: "t-1",
        artifactId: "art-1",
        comment: { id: "c-1", versionId: "ver-2" },
      }),
      "/a/ws-1/threads/t-1?studio=1&artifact=art-1&studioVersion=ver-2&comment=c-1",
    );
  });

  it("omits studioVersion when the comment is not version-scoped", () => {
    assert.equal(
      pushArtifactCommentPath({
        workspaceId: "ws-1",
        threadId: "t-1",
        artifactId: "art-1",
        comment: { id: "c-1", versionId: null },
      }),
      "/a/ws-1/threads/t-1?studio=1&artifact=art-1&comment=c-1",
    );
  });
});
