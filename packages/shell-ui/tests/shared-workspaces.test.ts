import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  ICapabilities,
  IMeResponse,
  IThreadSummary,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import { createShellActions } from "../src/shell/actions";
import {
  accountSwitcherModel,
  memberAccounts,
  principalAccounts,
} from "../src/shell/engine/accounts";
import { capabilitiesForThread } from "../src/shell/engine/permissions";
import type { IShellState } from "../src/shell/model/types";
import {
  sharedThreadEntries,
  sharedWorkspaceKey,
  sharedWorkspaceThreads,
} from "../src/shell/engine/shared-workspaces";

const workspace = (
  id: string,
  role: IWorkspaceSummary["role"],
): IWorkspaceSummary => ({
  id,
  accountId: `acc-${id}`,
  name: id,
  slug: id,
  role,
});

const thread = (patch: Partial<IThreadSummary>): IThreadSummary => ({
  id: "t1",
  workspaceId: "ws-acme",
  projectId: null,
  kind: "thread",
  title: "Roadmap",
  readOnly: false,
  createdBy: "u1",
  lastMessageAt: 1,
  lastSummary: null,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
  ...patch,
});

const home = (threads: IThreadSummary[]): IWorkspaceHome => ({
  workspace: {
    id: "ws-northwind",
    accountId: "acc-northwind",
    name: "Northwind",
    slug: "northwind",
  },
  role: "member",
  projects: [],
  threads,
  inbox: [],
  sandboxes: [],
});

describe("account switcher principal-only model", () => {
  it("lists only workspaces where the user is principal", () => {
    const accounts = [
      workspace("acme", "principal"),
      workspace("northwind", "member"),
      workspace("personal", "principal"),
    ];
    assert.deepEqual(
      principalAccounts(accounts).map(item => item.id),
      ["acme", "personal"],
    );
    assert.deepEqual(
      memberAccounts(accounts).map(item => item.id),
      ["northwind"],
    );
    const model = accountSwitcherModel(accounts, true);
    assert.deepEqual(
      model.accounts.map(item => item.id),
      ["acme", "personal"],
    );
    assert.equal(model.showList, true);
    assert.equal(model.showNote, false);
    assert.equal(model.showManage, true);
  });

  it("shows the member note when there are no principal accounts", () => {
    const accounts = [workspace("northwind", "member")];
    const model = accountSwitcherModel(accounts, false);
    assert.deepEqual(model.accounts, []);
    assert.equal(model.showList, false);
    assert.equal(model.showNote, true);
    assert.equal(model.showManage, false);
  });

  it("keeps principal accounts reachable from a member workspace", () => {
    const accounts = [
      workspace("acme", "principal"),
      workspace("northwind", "member"),
    ];
    const model = accountSwitcherModel(accounts, false);
    assert.deepEqual(
      model.accounts.map(item => item.id),
      ["acme"],
    );
    assert.equal(model.showNote, false);
    assert.equal(model.showManage, false);
  });
});

describe("shared workspace helpers", () => {
  it("keeps shared thread kind only", () => {
    const threads = [
      thread({ id: "t1", kind: "thread" }),
      thread({ id: "t2", kind: "cos" }),
      thread({ id: "t3", kind: "thread" }),
    ];
    assert.deepEqual(
      sharedWorkspaceThreads(home(threads)).map(item => item.id),
      ["t1", "t3"],
    );
    assert.deepEqual(sharedWorkspaceThreads(null), []);
  });

  it("namespaces shared workspace keyboard rows", () => {
    assert.equal(sharedWorkspaceKey("ws-northwind"), "shared:ws-northwind");
  });
});

describe("shared thread entries", () => {
  it("flattens member workspace threads with project names", () => {
    const northwind = workspace("northwind", "member");
    const acme = workspace("acme", "principal");
    const sharedHome: IWorkspaceHome = {
      ...home([
        thread({ id: "t1", workspaceId: "northwind", projectId: "p1" }),
        thread({ id: "t2", kind: "cos" }),
        thread({ id: "t3" }),
      ]),
      workspace: {
        id: northwind.id,
        accountId: northwind.accountId,
        name: northwind.name,
        slug: northwind.slug,
      },
      projects: [
        {
          id: "p1",
          workspaceId: northwind.id,
          name: "Launch",
          glyph: "folder",
          color: "gray",
          createdAt: 1,
        },
      ],
    };
    const entries = sharedThreadEntries(
      [acme, northwind],
      {
        northwind: sharedHome,
        acme: { ...sharedHome, role: "principal" },
      },
      new Set(["t3"]),
    );
    assert.deepEqual(
      entries.map(entry => [
        entry.thread.id,
        entry.workspace.id,
        entry.projectName,
      ]),
      [["t1", "northwind", "Launch"]],
    );
  });
});

const principalCaps: ICapabilities = {
  principal: true,
  cos: true,
  library: true,
  manageWorkspace: true,
  createThread: true,
  inviteToThread: true,
  linkResources: true,
};

const principalMe: IMeResponse = {
  user: { id: "u-demo", email: "demo@acme.test", name: "Demo" },
  account: { id: "acc-acme", name: "Acme", plan: "team" },
  isPrincipal: true,
  workspaces: [
    workspace("ws-acme", "principal"),
    workspace("ws-northwind", "member"),
  ],
  capabilities: principalCaps,
};

const ownHome: IWorkspaceHome = {
  ...home([]),
  workspace: {
    id: "ws-acme",
    accountId: "acc-acme",
    name: "Acme",
    slug: "acme",
  },
  role: "principal",
};

describe("shared thread capabilities and navigation", () => {
  it("drops principal capabilities for a thread from a member workspace", () => {
    const ownThread = thread({ id: "t-own", workspaceId: "ws-acme" });
    const shared = thread({ id: "t-shared", workspaceId: "ws-northwind" });
    assert.equal(
      capabilitiesForThread(principalMe, ownHome, ownThread).principal,
      true,
    );
    assert.equal(
      capabilitiesForThread(principalMe, ownHome, shared).principal,
      false,
    );
    assert.equal(
      capabilitiesForThread(principalMe, ownHome, shared).inviteToThread,
      false,
    );
    assert.equal(
      capabilitiesForThread(principalMe, ownHome, null).principal,
      true,
    );
  });

  it("opens a shared thread in the active account route", () => {
    let current = {
      activeAccountId: "ws-acme",
      activeNav: "inbox",
      activeThreadId: null,
    } as unknown as IShellState;
    const api = createShellActions(
      () => current,
      patch => {
        current = { ...current, ...patch };
      },
    );
    api.openSharedThread("t-shared");
    assert.equal(current.activeAccountId, "ws-acme");
    assert.equal(current.activeNav, "thread");
    assert.equal(current.activeThreadId, "t-shared");
  });
});
