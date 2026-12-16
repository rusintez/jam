import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  ICapabilities,
  IMeResponse,
  IThreadSummary,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import {
  canInviteToThreadUi,
  canWriteThreadUi,
  capabilitiesForWorkspace,
  isWorkspacePrincipal,
  visibleNavItems,
} from "../src/shell/engine/permissions";

const principalCaps: ICapabilities = {
  principal: true,
  cos: true,
  library: true,
  manageWorkspace: true,
  createThread: true,
  inviteToThread: true,
  linkResources: true,
};

const me: IMeResponse = {
  user: { id: "u-principal", email: "avery@acme.test", name: "Avery Quinn" },
  account: { id: "acc-acme", name: "Acme Inc", plan: "team", seatLimit: 5 },
  isPrincipal: true,
  workspaces: [],
  capabilities: principalCaps,
};

const home = (role: "principal" | "member"): IWorkspaceHome => ({
  workspace: {
    id: "ws-shared",
    accountId: "acc-northwind",
    name: "Northwind Studio",
    slug: "northwind",
  },
  role,
  projects: [],
  threads: [],
  inbox: [],
  sandboxes: [],
});

const thread: IThreadSummary = {
  id: "t-shared",
  workspaceId: "ws-shared",
  projectId: null,
  kind: "thread",
  title: "Shared thread",
  readOnly: false,
  createdBy: "u-maya",
  lastMessageAt: null,
  lastSummary: null,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
};

describe("workspace-scoped capabilities", () => {
  it("drops principal capabilities in a member workspace", () => {
    assert.equal(
      capabilitiesForWorkspace(me, home("principal")).principal,
      true,
    );
    const member = capabilitiesForWorkspace(me, home("member"));
    assert.equal(member.principal, false);
    assert.deepEqual(visibleNavItems(member), ["inbox", "drive"]);
    assert.equal(canInviteToThreadUi(thread, member), false);
    assert.equal(canWriteThreadUi(thread, member), true);
    assert.equal(isWorkspacePrincipal(me, home("principal")), true);
    assert.equal(isWorkspacePrincipal(me, home("member")), false);
    assert.equal(
      capabilitiesForWorkspace(null, home("principal")).principal,
      false,
    );
    assert.equal(capabilitiesForWorkspace(me, null).principal, false);
  });
});
