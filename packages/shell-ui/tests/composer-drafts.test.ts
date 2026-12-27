// @vitest-environment jsdom
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "vitest";
import { createShellActions } from "../src/shell/actions";
import {
  COMPOSER_DRAFT_STORAGE_PREFIX,
  composerDraftKey,
  pruneComposerDrafts,
  readComposerDraft,
  writeComposerDraft,
  type IComposerDraftStorage,
} from "../src/shell/engine/composer-drafts";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import type { IShellRoute } from "../src/shell/engine/routes";
import type { IShellState } from "../src/shell/model/types";

const memoryStorage = () => {
  const data = new Map<string, string>();
  const storage: IComposerDraftStorage = {
    get length() {
      return data.size;
    },
    key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: key => void data.delete(key),
  };
  return { storage, data };
};

describe("composer draft storage: round trip and clearing", () => {
  it("stores drafts per workspace, user, and thread and reads them back", () => {
    const { storage } = memoryStorage();
    writeComposerDraft("w1", "u1", "t1", "hello there", storage, 10);
    writeComposerDraft("w1", "u1", "t2", "other thread", storage, 20);
    writeComposerDraft("w1", "u2", "t1", "someone else", storage, 30);
    writeComposerDraft("w2", "u1", "t1", "another workspace", storage, 40);
    assert.equal(readComposerDraft("w1", "u1", "t1", storage), "hello there");
    assert.equal(readComposerDraft("w1", "u1", "t2", storage), "other thread");
    assert.equal(readComposerDraft("w1", "u2", "t1", storage), "someone else");
    assert.equal(
      readComposerDraft("w2", "u1", "t1", storage),
      "another workspace",
    );
    assert.equal(readComposerDraft("w1", "u1", "t3", storage), "");
    assert.equal(
      composerDraftKey("w1", "u1", "t1"),
      `${COMPOSER_DRAFT_STORAGE_PREFIX}w1:u1:t1`,
    );
  });

  it("clears the draft for empty or whitespace-only text", () => {
    const { storage, data } = memoryStorage();
    writeComposerDraft("w1", "u1", "t1", "some text", storage);
    writeComposerDraft("w1", "u1", "t1", "   \n ", storage);
    assert.equal(data.size, 0);
    assert.equal(readComposerDraft("w1", "u1", "t1", storage), "");
  });
});

describe("composer draft storage: pruning", () => {
  it("keeps the newest drafts and never prunes the active one", () => {
    const { storage, data } = memoryStorage();
    for (const [thread, time] of [
      ["t1", 1],
      ["t2", 2],
      ["t3", 3],
      ["t4", 4],
    ] as const) {
      writeComposerDraft("w1", "u1", thread, `text ${thread}`, storage, time);
    }
    pruneComposerDrafts(composerDraftKey("w1", "u1", "t1"), 2, storage);
    assert.deepEqual([...data.keys()].toSorted(), [
      composerDraftKey("w1", "u1", "t1"),
      composerDraftKey("w1", "u1", "t4"),
    ]);
  });
});

describe("composer draft storage: parsing", () => {
  it("tolerates plain-text drafts and ignores malformed records", () => {
    const { storage, data } = memoryStorage();
    data.set(composerDraftKey("w1", "u1", "t1"), "legacy text");
    data.set(composerDraftKey("w1", "u1", "t2"), '{"nope":true}');
    data.set(composerDraftKey("w1", "u1", "t3"), "null");
    assert.equal(readComposerDraft("w1", "u1", "t1", storage), "legacy text");
    assert.equal(readComposerDraft("w1", "u1", "t2", storage), "");
    assert.equal(readComposerDraft("w1", "u1", "t3", storage), "");
  });
});

describe("composer draft storage: unavailable storage", () => {
  it("never throws when storage is unavailable", () => {
    const broken: IComposerDraftStorage = {
      length: 0,
      key: () => {
        throw new Error("blocked");
      },
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    assert.equal(readComposerDraft("w1", "u1", "t1", broken), "");
    assert.doesNotThrow(() =>
      writeComposerDraft("w1", "u1", "t1", "text", broken),
    );
    assert.doesNotThrow(() => pruneComposerDrafts(null, 1, broken));
    assert.equal(readComposerDraft("w1", "u1", "t1", null), "");
  });
});

describe("composer draft storage: full storage", () => {
  it("frees older drafts and retries when storage is full", () => {
    const { data } = memoryStorage();
    let full = true;
    const storage: IComposerDraftStorage = {
      get length() {
        return data.size;
      },
      key: index => [...data.keys()][index] ?? null,
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => {
        if (full) throw new Error("QuotaExceededError");
        data.set(key, value);
      },
      removeItem: key => {
        data.delete(key);
        full = false;
      },
    };
    data.set(composerDraftKey("w1", "u1", "old-a"), "old");
    data.set(composerDraftKey("w1", "u1", "old-b"), "old");
    writeComposerDraft("w1", "u1", "t1", "important draft", storage);
    assert.equal(
      readComposerDraft("w1", "u1", "t1", storage),
      "important draft",
    );
    assert.equal(data.size, 1);
  });
});

const me = (userId: string): IShellState["me"] => ({
  user: { id: userId, email: `${userId}@example.com`, name: userId },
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
});

const threadSummary = (id: string, workspaceId: string) =>
  ({ id, workspaceId }) as IThreadSummary;

const snapshotFor = (id: string, workspaceId: string) =>
  ({ thread: threadSummary(id, workspaceId) }) as IShellState["snapshot"];

const baseState = (patch: Partial<IShellState> = {}): IShellState => ({
  me: me("u1"),
  home: {
    workspace: { id: "w1", accountId: "a1", name: "W", slug: "w" },
    role: "principal",
    projects: [],
    threads: [threadSummary("t1", "w1"), threadSummary("t2", "w1")],
    inbox: [],
    sandboxes: [],
  },
  snapshot: null,
  activeAccountId: "w1",
  activeNav: "inbox",
  activeThreadId: null,
  sidebarOpen: false,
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
  composer: "",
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
  ...patch,
});

const threadRoute = (
  threadId: string,
  patch: Partial<IShellRoute> = {},
): IShellRoute => ({
  accountId: "w1",
  view: "thread",
  threadId,
  studioOpen: false,
  studioArtifactId: null,
  studioBoardId: null,
  ...patch,
});

const actionsFor = (initial: IShellState = baseState()) => {
  let current = initial;
  const api = createShellActions(
    () => current,
    patch => {
      current = { ...current, ...patch };
    },
  );
  return { api, get: () => current };
};

const reload = (userId = "u1", workspaceId = "w1") =>
  actionsFor(baseState({ me: me(userId), activeAccountId: workspaceId }));

beforeEach(() => {
  localStorage.clear();
});

describe("composer drafts in shell actions: reload and threads", () => {
  it("restores an unsubmitted draft after a page reload", () => {
    const { api } = reload();
    api.applyRoute(threadRoute("t1"));
    api.setComposer("half typed message");
    const { api: reloaded, get } = reload();
    reloaded.applyRoute(threadRoute("t1"));
    assert.equal(get().composer, "half typed message");
  });

  it("keeps a separate draft per thread across thread switches", () => {
    const { api, get } = reload();
    api.applyRoute(threadRoute("t1"));
    api.setComposer("draft one");
    api.applyRoute(threadRoute("t2"));
    assert.equal(get().composer, "");
    api.setComposer("draft two");
    api.applyRoute(threadRoute("t1"));
    assert.equal(get().composer, "draft one");
    api.applyRoute(threadRoute("t2"));
    assert.equal(get().composer, "draft two");
  });
});

describe("composer drafts in shell actions: send, prefill, and users", () => {
  it("clears the stored draft when the composer is emptied on send", () => {
    const { api, get } = reload();
    api.applyRoute(threadRoute("t1"));
    api.setComposer("send me");
    api.setComposer("");
    assert.equal(
      localStorage.getItem(composerDraftKey("w1", "u1", "t1")),
      null,
    );
    const { api: reloaded, get: reloadedGet } = reload();
    reloaded.applyRoute(threadRoute("t1"));
    assert.equal(reloadedGet().composer, "");
    assert.equal(get().composer, "");
  });

  it("restores a failed send to its own thread even after switching", () => {
    const { api, get } = reload();
    api.applyRoute(threadRoute("t1"));
    api.setComposer("try to send");
    api.setComposer("");
    api.applyRoute(threadRoute("t2"));
    api.restoreComposerDraft("w1", "t1", "try to send");
    assert.equal(get().composer, "");
    assert.equal(readComposerDraft("w1", "u1", "t1"), "try to send");
    assert.equal(readComposerDraft("w1", "u1", "t2"), "");
    api.applyRoute(threadRoute("t1"));
    assert.equal(get().composer, "try to send");
  });

  it("persists prefilled prompts and keeps the draft when opening studio", () => {
    const { api, get } = reload();
    api.openThreadPrefilled("t1", "Catch me up", "thread");
    assert.equal(get().composer, "Catch me up");
    assert.equal(readComposerDraft("w1", "u1", "t1"), "Catch me up");
    api.openArtifact("t1", "art1");
    assert.equal(get().composer, "Catch me up");
    const { api: reloaded, get: reloadedGet } = reload();
    reloaded.applyRoute(threadRoute("t1"));
    assert.equal(reloadedGet().composer, "Catch me up");
  });
});

describe("composer drafts in shell actions: scoping", () => {
  it("does not leak drafts across signed-in users", () => {
    const { api } = reload();
    api.applyRoute(threadRoute("t1"));
    api.setComposer("private notes");
    const { api: other, get } = reload("u2");
    other.applyRoute(threadRoute("t1"));
    assert.equal(get().composer, "");
  });

  it("does not leak drafts across workspaces", () => {
    const { api } = reload();
    api.applyRoute(threadRoute("t1"));
    api.setComposer("workspace one notes");
    const { api: other, get } = reload("u1", "w2");
    other.setSnapshot(snapshotFor("t3", "w2"));
    other.applyRoute(threadRoute("t3", { accountId: "w2" }));
    assert.equal(get().composer, "");
    assert.equal(readComposerDraft("w2", "u1", "t3"), "");
  });
});

describe("composer drafts in shell actions: shared threads", () => {
  it("restores a shared thread's draft once its snapshot names the workspace", () => {
    writeComposerDraft("w2", "u1", "t9", "shared thread notes");
    const { api, get } = reload();
    api.openSharedThread("t9");
    assert.equal(get().activeAccountId, "w1");
    assert.equal(get().composer, "");
    api.setSnapshot(snapshotFor("t9", "w2"));
    assert.equal(get().composer, "shared thread notes");
  });

  it("saves shared thread drafts under the thread's own workspace", () => {
    const { api } = reload();
    api.openSharedThread("t9");
    api.setSnapshot(snapshotFor("t9", "w2"));
    api.setComposer("reply to shared thread");
    assert.equal(readComposerDraft("w2", "u1", "t9"), "reply to shared thread");
    assert.equal(readComposerDraft("w1", "u1", "t9"), "");
    const { api: other, get } = reload();
    other.openSharedThread("t9");
    other.setSnapshot(snapshotFor("t9", "w2"));
    assert.equal(get().composer, "reply to shared thread");
  });
});
