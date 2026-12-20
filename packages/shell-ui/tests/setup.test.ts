import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type {
  ISetupAction,
  IThreadSummary,
  IWorkspaceSetup,
} from "@uikit/shell-api/contracts";
import {
  eligibleInviteThreads,
  setupActionFor,
  setupActionMeta,
  setupCountLabel,
  setupEmailPlaceholders,
  setupFinished,
  setupFirstOpenId,
  setupProgress,
  setupSkippedActions,
  setupStatusLabel,
  startPromptForThread,
  teammateCatchUpDraft,
  teammateReplyDraft,
} from "../src/shell/engine/setup";
import { createShellActions } from "../src/shell/actions";
import type { IShellState } from "../src/shell/model/types";

const action = (
  id: ISetupAction["id"],
  status: ISetupAction["status"],
  extra: Partial<ISetupAction> = {},
): ISetupAction => ({ id, status, ...extra });

const summary = (patch: Partial<IWorkspaceSetup> = {}): IWorkspaceSetup => ({
  revision: 1,
  hidden: false,
  collapsed: false,
  skipped: [],
  completed: 0,
  total: 4,
  actions: [
    action("thread", "open"),
    action("project", "open"),
    action("brand", "open"),
    action("invite", "open"),
  ],
  ...patch,
});

const thread = (
  id: string,
  patch: Partial<IThreadSummary> = {},
): IThreadSummary => ({
  id,
  workspaceId: "w1",
  projectId: null,
  kind: "thread",
  title: id,
  readOnly: false,
  createdBy: "u1",
  lastMessageAt: null,
  lastSummary: null,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
  ...patch,
});

const testMe: IShellState["me"] = {
  user: { id: "u1", email: "owner@example.com", name: "Owner" },
  account: { id: "a1", name: "A", plan: "free" },
  isPrincipal: true,
  workspaces: [],
  capabilities: {
    principal: true,
    cos: true,
    library: true,
    manageWorkspace: true,
    createThread: true,
    inviteToThread: true,
    linkResources: true,
  },
};

const testHome: IShellState["home"] = {
  workspace: { id: "w1", accountId: "a1", name: "W", slug: "w" },
  role: "principal",
  projects: [],
  threads: [],
  inbox: [],
  sandboxes: [],
};

const shellState = (): IShellState => ({
  me: testMe,
  home: testHome,
  snapshot: null,
  activeAccountId: "a1",
  activeNav: "inbox",
  activeThreadId: null,
  sidebarOpen: true,
  sidebarCollapsed: false,
  sidebarWidth: 272,
  contextOpen: false,
  contextWidth: 320,
  studioWidth: 420,
  studioOpen: false,
  studioArtifactId: null,
  terminalOpen: false,
  terminalHeight: 220,
  terminalSandboxId: null,
  studioBoardId: null,
  commentsRevision: 0,
  teamRevision: 0,
  composer: "draft",
  inviteOpen: false,
  inviteThreadId: null,
  inviteThreadTitle: null,
  newThreadOpen: false,
  newThreadProjectId: null,
  newThreadPurpose: null,
  newAccountOpen: false,
  pendingThreadIntent: null,
  focusComposerThreadId: null,
  setupRevision: 0,
  loading: false,
  signedOut: false,
  error: null,
});

const actionsWithState = () => {
  let current = shellState();
  const api = createShellActions(
    () => current,
    patch => {
      current = { ...current, ...patch };
    },
  );
  return { api, get: () => current };
};

describe("workspace setup helpers", () => {
  it("keeps four stable actions and email placeholders out of progress", () => {
    assert.deepEqual(
      summary().actions.map(item => item.id),
      ["thread", "project", "brand", "invite"],
    );
    assert.equal(setupActionMeta("brand").title, "Set up your company brand");
    assert.deepEqual(setupEmailPlaceholders, [
      { name: "Gmail", status: "Coming soon" },
      { name: "Microsoft 365", status: "Coming soon" },
    ]);
  });

  it("derives progress, hints, and finished labels", () => {
    const open = summary();
    assert.equal(setupFinished(open), false);
    assert.equal(setupStatusLabel(open), "Set up your workspace");
    assert.equal(setupCountLabel(open), "0 of 4");
    assert.equal(setupFirstOpenId(open), "thread");
    assert.equal(setupProgress(open), 0);
    const done = summary({
      completed: 4,
      actions: [
        action("thread", "completed"),
        action("project", "completed"),
        action("brand", "completed"),
        action("invite", "completed"),
      ],
    });
    assert.equal(setupFinished(done), true);
    assert.equal(setupStatusLabel(done), "Workspace ready");
    assert.equal(setupCountLabel(done), "4 of 4");
    assert.equal(setupProgress(done), 1);
    assert.equal(setupFirstOpenId(done), null);
  });
});

describe("workspace setup skip and invite helpers", () => {
  it("derives set-aside state and skipped rows", () => {
    const setAside = summary({
      completed: 1,
      total: 1,
      skipped: ["project", "brand", "invite"],
      actions: [
        action("thread", "completed"),
        action("project", "skipped"),
        action("brand", "skipped"),
        action("invite", "skipped"),
      ],
    });
    assert.equal(setupFinished(setAside), true);
    assert.equal(setupStatusLabel(setAside), "Setup set aside");
    assert.deepEqual(
      setupSkippedActions(setAside).map(item => item.id),
      ["project", "brand", "invite"],
    );
    assert.equal(setupProgress(setAside), 1);
    assert.equal(setupActionFor(setAside, "thread")?.status, "completed");
  });

  it("orders eligible invite threads and builds contextual drafts", () => {
    const eligible = eligibleInviteThreads([
      thread("old", { lastMessageAt: 10 }),
      thread("cos", { kind: "cos", lastMessageAt: 999 }),
      thread("readonly", { readOnly: true, lastMessageAt: 500 }),
      thread("new", { lastMessageAt: 20 }),
      thread("created", { createdAt: 30 }),
    ]);
    assert.deepEqual(
      eligible.map(item => item.id),
      ["created", "new", "old"],
    );
    assert.match(startPromptForThread("January launch"), /January launch/);
    assert.match(startPromptForThread(""), /first draft/);
    assert.match(teammateCatchUpDraft("Launch"), /Launch/);
    assert.match(teammateReplyDraft("Launch"), /Help me draft a reply/);
  });
});

describe("workspace setup route intent", () => {
  it("opens invite and context targets across route sync", () => {
    const { api, get } = actionsWithState();
    api.queueThreadIntent({
      threadId: "t1",
      context: true,
      invite: { id: "t1", title: "Shared" },
    });
    api.applyRoute({
      accountId: "a1",
      view: "thread",
      threadId: "t1",
      studioOpen: false,
      studioArtifactId: null,
      studioBoardId: null,
    });
    const state = get();
    assert.equal(state.contextOpen, true);
    assert.equal(state.inviteOpen, true);
    assert.equal(state.inviteThreadId, "t1");
    assert.equal(state.inviteThreadTitle, "Shared");
    assert.equal(state.pendingThreadIntent, null);
    assert.equal(state.composer, "");
  });
});

describe("workspace setup event refresh", () => {
  it("increments setup revision on relevant account events only", () => {
    const { api, get } = actionsWithState();
    api.applyAccountEvent({ type: "team.changed" });
    assert.equal(get().setupRevision, 1);
    api.applyAccountEvent({ type: "workspace.refresh" });
    assert.equal(get().setupRevision, 2);
    api.applyAccountEvent({
      type: "resource.updated",
      resource: {
        id: "r1",
        workspaceId: "w1",
        kind: "connector",
        name: "CRM",
        ownerUserId: "u1",
        createdAt: 1,
      },
    });
    assert.equal(get().setupRevision, 2);
  });
});

describe("workspace setup invite actions", () => {
  it("opens invite dialogs with explicit targets and clears them", () => {
    const { api, get } = actionsWithState();
    api.openInvite({ id: "t2", title: "Launch review" });
    assert.equal(get().inviteOpen, true);
    assert.equal(get().inviteThreadId, "t2");
    assert.equal(get().inviteThreadTitle, "Launch review");
    assert.equal(get().sidebarOpen, false);
    api.closeInvite();
    assert.equal(get().inviteOpen, false);
    assert.equal(get().inviteThreadId, null);
    assert.equal(get().inviteThreadTitle, null);
  });
});
