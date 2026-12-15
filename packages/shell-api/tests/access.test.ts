import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  canAccessCos,
  canAccessLibrary,
  canAccessThread,
  canAccessWorkspace,
  canInviteToThread,
  canLinkResource,
  canManageWorkspace,
  canWriteThread,
  capabilitiesFor,
  isPrincipal,
  roleForMember,
} from "../src/tenancy/access";
import { planInviteAcceptance } from "../src/tenancy/invites";

const principal = { userId: "owner", principalUserId: "owner" };
const member = { userId: "teammate", principalUserId: "owner" };

const shared = {
  kind: "thread" as const,
  readOnly: false,
  memberIds: ["teammate"],
};
const readOnly = {
  kind: "thread" as const,
  readOnly: true,
  memberIds: ["teammate"],
};
const cos = { kind: "cos" as const, readOnly: false, memberIds: ["teammate"] };

describe("principal and member capabilities", () => {
  it("distinguishes principal from member", () => {
    assert.equal(isPrincipal(principal), true);
    assert.equal(isPrincipal(member), false);
    assert.equal(roleForMember(principal), "principal");
    assert.equal(roleForMember(member), "member");
  });

  it("reports capabilities", () => {
    assert.deepEqual(capabilitiesFor(principal), {
      principal: true,
      cos: true,
      library: true,
      manageWorkspace: true,
      createThread: true,
      inviteToThread: true,
      linkResources: true,
    });
    assert.deepEqual(capabilitiesFor(member), {
      principal: false,
      cos: false,
      library: false,
      manageWorkspace: false,
      createThread: false,
      inviteToThread: false,
      linkResources: false,
    });
  });
});

describe("principal-only surfaces", () => {
  it("keeps CoS and Library principal-only", () => {
    assert.equal(canAccessCos(principal), true);
    assert.equal(canAccessCos(member), false);
    assert.equal(canAccessLibrary(principal), true);
    assert.equal(canAccessLibrary(member), false);
    assert.equal(canManageWorkspace(principal), true);
    assert.equal(canManageWorkspace(member), false);
  });

  it("limits member workspace access to shared threads", () => {
    assert.equal(
      canAccessWorkspace(principal, { hasSharedThread: false }),
      true,
    );
    assert.equal(canAccessWorkspace(member, { hasSharedThread: false }), false);
    assert.equal(canAccessWorkspace(member, { hasSharedThread: true }), true);
  });
});

describe("thread policy", () => {
  it("checks access and CoS isolation", () => {
    const unshared = {
      kind: "thread" as const,
      readOnly: false,
      memberIds: [],
    };
    assert.equal(canAccessThread(principal, unshared), true);
    assert.equal(canAccessThread(member, shared), true);
    assert.equal(canAccessThread(member, unshared), false);
    assert.equal(canAccessThread(member, cos), false);
    assert.equal(canAccessThread(principal, cos), true);
  });

  it("checks editable vs read-only writes", () => {
    assert.equal(canWriteThread(principal, shared), true);
    assert.equal(canWriteThread(member, shared), true);
    assert.equal(canWriteThread(member, readOnly), false);
    assert.equal(canWriteThread(principal, readOnly), false);
    assert.equal(canWriteThread(member, cos), false);
  });

  it("allows invites and links only for principal on editable threads", () => {
    assert.equal(canInviteToThread(principal, shared), true);
    assert.equal(canInviteToThread(member, shared), false);
    assert.equal(canInviteToThread(principal, readOnly), false);
    assert.equal(canInviteToThread(principal, cos), false);
    assert.equal(canLinkResource(principal, shared), true);
    assert.equal(canLinkResource(member, shared), false);
    assert.equal(canLinkResource(principal, readOnly), false);
  });
});

describe("invite acceptance plans", () => {
  it("adds new members once", () => {
    assert.deepEqual(
      planInviteAcceptance({
        threadKind: "thread",
        readOnly: false,
        existingAccountRole: null,
        alreadyThreadMember: false,
      }),
      { accountRole: "member", addThreadMember: true },
    );
    assert.deepEqual(
      planInviteAcceptance({
        threadKind: "thread",
        readOnly: false,
        existingAccountRole: "member",
        alreadyThreadMember: true,
      }),
      { accountRole: "member", addThreadMember: false },
    );
  });
});

describe("invite acceptance guards", () => {
  it("keeps principals out of thread membership", () => {
    assert.deepEqual(
      planInviteAcceptance({
        threadKind: "thread",
        readOnly: false,
        existingAccountRole: "principal",
        alreadyThreadMember: false,
      }),
      { accountRole: "principal", addThreadMember: false },
    );
  });

  it("rejects read-only and CoS invites", () => {
    assert.equal(
      planInviteAcceptance({
        threadKind: "thread",
        readOnly: true,
        existingAccountRole: null,
        alreadyThreadMember: false,
      }),
      null,
    );
    assert.equal(
      planInviteAcceptance({
        threadKind: "cos",
        readOnly: false,
        existingAccountRole: null,
        alreadyThreadMember: false,
      }),
      null,
    );
  });
});
