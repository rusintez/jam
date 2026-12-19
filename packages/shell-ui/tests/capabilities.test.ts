import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  canInviteToThreadUi,
  canManageAccountUi,
  canManageThreadResourcesUi,
  canWriteThreadUi,
  visibleNavItems,
} from "../src/shell/engine/permissions";
import type { ICapabilities, IThreadSummary } from "@uikit/shell-api/contracts";

const principal: ICapabilities = {
  principal: true,
  cos: true,
  library: true,
  manageWorkspace: true,
  createThread: true,
  inviteToThread: true,
  linkResources: true,
};

const member: ICapabilities = {
  principal: false,
  cos: false,
  library: false,
  manageWorkspace: false,
  createThread: false,
  inviteToThread: false,
  linkResources: false,
};

const thread = (patch: Partial<IThreadSummary> = {}): IThreadSummary => ({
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
  ...patch,
});

describe("shell UI permissions", () => {
  it("shows CoS and Library nav only to the principal", () => {
    assert.deepEqual(visibleNavItems(principal), [
      "inbox",
      "cos",
      "library",
      "drive",
    ]);
    assert.deepEqual(visibleNavItems(member), ["inbox", "drive"]);
    assert.equal(canManageAccountUi(principal), true);
    assert.equal(canManageAccountUi(member), false);
  });

  it("allows writes only on editable accessible threads", () => {
    assert.equal(canWriteThreadUi(thread(), principal), true);
    assert.equal(canWriteThreadUi(thread(), member), true);
    assert.equal(
      canWriteThreadUi(thread({ readOnly: true }), principal),
      false,
    );
    assert.equal(canWriteThreadUi(thread({ readOnly: true }), member), false);
    assert.equal(canWriteThreadUi(thread({ kind: "cos" }), member), false);
    assert.equal(canWriteThreadUi(thread({ kind: "cos" }), principal), true);
  });

  it("allows thread invites only for principal on editable normal threads", () => {
    assert.equal(canInviteToThreadUi(thread(), principal), true);
    assert.equal(canInviteToThreadUi(thread(), member), false);
    assert.equal(
      canInviteToThreadUi(thread({ readOnly: true }), principal),
      false,
    );
    assert.equal(
      canInviteToThreadUi(thread({ kind: "cos" }), principal),
      false,
    );
    assert.equal(canManageThreadResourcesUi(thread(), principal), true);
    assert.equal(canManageThreadResourcesUi(thread(), member), false);
    assert.equal(
      canManageThreadResourcesUi(thread({ readOnly: true }), principal),
      false,
    );
    assert.equal(
      canManageThreadResourcesUi(thread({ kind: "cos" }), principal),
      false,
    );
  });
});
