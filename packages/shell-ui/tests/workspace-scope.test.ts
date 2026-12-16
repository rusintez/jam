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
import { createFixtureTransport } from "../src/shell/transport/fixture";
import { fixtureThreadIds } from "../src/shell/transport/fixture-data";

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
    assert.deepEqual(visibleNavItems(member), ["inbox"]);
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

describe("fixture guest workspace", () => {
  it("lists a member workspace with shared threads only", async () => {
    const transport = createFixtureTransport();
    const response = await transport.getMe();
    const guest = response.workspaces.find(item => item.id === "ws-northwind");
    assert.equal(guest?.role, "member");
    const guestHome = await transport.listWorkspace("ws-northwind");
    assert.equal(guestHome.role, "member");
    assert.equal(guestHome.cosThreadId, null);
    assert.deepEqual(
      guestHome.threads.map(item => item.id).toSorted(),
      [fixtureThreadIds.northwind, fixtureThreadIds.northwindBrief].toSorted(),
    );
    assert.ok(guestHome.inbox.every(row => row.workspaceId === "ws-northwind"));
    const capabilities = capabilitiesForWorkspace(response, guestHome);
    assert.equal(capabilities.cos, false);
    assert.equal(capabilities.library, false);
    assert.equal(capabilities.inviteToThread, false);
  });

  it("rejects principal-only actions in the member workspace", async () => {
    const transport = createFixtureTransport({ autoRespond: false });
    await assert.rejects(
      () =>
        transport.createThread({
          workspaceId: "ws-northwind",
          title: "Nope",
        }),
      /Forbidden/,
    );
    await assert.rejects(
      () =>
        transport.inviteToThread({
          threadId: fixtureThreadIds.northwind,
          email: "guest@acme.test",
          role: "member",
        }),
      /Forbidden/,
    );
  });
});
