import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  IThreadSummary,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import {
  accountSwitcherModel,
  memberAccounts,
  principalAccounts,
} from "../src/shell/engine/accounts";
import {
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
