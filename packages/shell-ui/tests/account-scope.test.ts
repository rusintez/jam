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
  capabilitiesForAccount,
  isAccountPrincipal,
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

describe("account-scoped capabilities", () => {
  it("drops principal capabilities in a member account", () => {
    assert.equal(capabilitiesForAccount(me, home("principal")).principal, true);
    const member = capabilitiesForAccount(me, home("member"));
    assert.equal(member.principal, false);
    assert.deepEqual(visibleNavItems(member), ["inbox", "drive"]);
    assert.equal(canInviteToThreadUi(thread, member), false);
    assert.equal(canWriteThreadUi(thread, member), true);
    assert.equal(isAccountPrincipal(me, home("principal")), true);
    assert.equal(isAccountPrincipal(me, home("member")), false);
    assert.equal(
      capabilitiesForAccount(null, home("principal")).principal,
      false,
    );
    assert.equal(capabilitiesForAccount(me, null).principal, false);
  });
});
