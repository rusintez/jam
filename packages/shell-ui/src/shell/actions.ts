import type {
  IMeResponse,
  IThreadEvent,
  IThreadMessage,
  IThreadSnapshot,
  IWorkspaceEvent,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import { preserveInboxReads } from "./engine/inbox";
import { applyAccountEventToHome } from "./engine/home";
import {
  addOptimisticToSnapshot,
  applyThreadEventToSnapshot,
  removeMessageFromSnapshot,
} from "./engine/snapshot";
import type { IShellNavItem } from "./engine/permissions";
import { clampSidebarWidth } from "./engine/sidebar";
import { clampContextWidth } from "./engine/context";
import { clampStudioWidth } from "./engine/studio";
import { clampTerminalHeight } from "./engine/terminal";
import {
  readComposerDraft,
  writeComposerDraft,
} from "./engine/composer-drafts";
import type { IShellRoute } from "./engine/routes";
import type {
  IInviteTarget,
  ISetupThreadPurpose,
  IShellHydrateInput,
  IShellState,
  IThreadIntent,
} from "./model/types";

export type IShellGet = () => IShellState;
export type IShellSet = (patch: Partial<IShellState>) => void;

// Drafts belong to the thread's own workspace, which can differ from the
// active account when a shared thread is opened from "Shared with you".
const listedWorkspaceId = (home: IShellState["home"], threadId: string) => {
  const thread = home?.threads.find(item => item.id === threadId);
  const inboxItem = home?.inbox.find(item => item.threadId === threadId);
  return thread?.workspaceId ?? inboxItem?.workspaceId ?? null;
};

const threadWorkspaceId = (state: IShellState, threadId: string | null) => {
  if (!threadId) return null;
  const snapshot = state.snapshot;
  if (snapshot?.thread.id === threadId) return snapshot.thread.workspaceId;
  return listedWorkspaceId(state.home, threadId);
};

const writeDraft = (
  state: IShellState,
  workspaceId: string | null,
  threadId: string | null,
  text: string,
) => {
  const userId = state.me?.user.id;
  if (workspaceId && userId && threadId) {
    writeComposerDraft(workspaceId, userId, threadId, text);
  }
};

const composerDraftFor = (state: IShellState, threadId: string | null) => {
  const userId = state.me?.user.id;
  const workspaceId = threadWorkspaceId(state, threadId);
  return workspaceId && userId && threadId
    ? readComposerDraft(workspaceId, userId, threadId)
    : "";
};

const saveComposerDraft = (
  state: IShellState,
  threadId: string | null,
  text: string,
) => writeDraft(state, threadWorkspaceId(state, threadId), threadId, text);

const snapshotPatch = (
  current: IShellState,
  snapshot: IShellState["snapshot"],
): Partial<IShellState> => {
  const patch: Partial<IShellState> = { snapshot, loading: false };
  if (
    snapshot &&
    snapshot.thread.id === current.activeThreadId &&
    current.composer === ""
  ) {
    const draft = composerDraftFor(
      { ...current, snapshot },
      snapshot.thread.id,
    );
    if (draft) patch.composer = draft;
  }
  return patch;
};

const hydrateShell = (set: IShellSet, input: IShellHydrateInput) => {
  set({
    me: input.me,
    home: input.home,
    activeAccountId: input.home.workspace.id,
    activeNav: "inbox",
    activeThreadId: null,
    snapshot: null,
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
    sidebarOpen: false,
    contextOpen: false,
    studioOpen: false,
    studioArtifactId: null,
    terminalOpen: false,
    terminalSandboxId: null,
    studioBoardId: null,
    teamRevision: 0,
    loading: false,
    signedOut: false,
    error: null,
  });
};

const markSignedOut = (set: IShellSet) => {
  set({
    me: null,
    home: null,
    snapshot: null,
    activeAccountId: null,
    activeNav: "inbox",
    activeThreadId: null,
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
    sidebarOpen: false,
    contextOpen: false,
    studioOpen: false,
    studioArtifactId: null,
    terminalOpen: false,
    terminalSandboxId: null,
    studioBoardId: null,
    loading: false,
    signedOut: true,
    error: null,
  });
};

const selectShellAccount = (
  get: IShellGet,
  set: IShellSet,
  accountId: string,
) => {
  if (get().home?.workspace.id === accountId) return;
  set({
    activeAccountId: accountId,
    activeNav: "inbox",
    activeThreadId: null,
    snapshot: null,
    composer: "",
    sidebarOpen: false,
    inviteOpen: false,
    inviteThreadId: null,
    inviteThreadTitle: null,
    newThreadOpen: false,
    newThreadProjectId: null,
    newThreadPurpose: null,
    pendingThreadIntent: null,
    focusComposerThreadId: null,
    studioOpen: false,
    studioArtifactId: null,
    terminalOpen: false,
    terminalSandboxId: null,
    studioBoardId: null,
    error: null,
  });
};

const selectShellNav = (get: IShellGet, set: IShellSet, nav: IShellNavItem) => {
  const home = get().home;
  if (!home) return;
  if (nav === "cos") {
    set({
      activeNav: "cos",
      activeThreadId: home.cosThreadId ?? null,
      snapshot: null,
      contextOpen: false,
      sidebarOpen: false,
      studioOpen: false,
      studioArtifactId: null,
      terminalOpen: false,
      terminalSandboxId: null,
      studioBoardId: null,
    });
    return;
  }
  set({
    activeNav: nav,
    activeThreadId: null,
    snapshot: null,
    sidebarOpen: false,
    studioOpen: false,
    studioArtifactId: null,
    terminalOpen: false,
    terminalSandboxId: null,
    studioBoardId: null,
  });
};

const openShellThread = (get: IShellGet, set: IShellSet, threadId: string) => {
  const current = get();
  set({
    activeNav: "thread",
    activeThreadId: threadId,
    snapshot: null,
    composer: composerDraftFor(current, threadId),
    contextOpen: false,
    sidebarOpen: false,
    inviteOpen: false,
    inviteThreadId: null,
    inviteThreadTitle: null,
    newThreadOpen: false,
    newThreadProjectId: null,
    newThreadPurpose: null,
    pendingThreadIntent: null,
    studioOpen: false,
    studioArtifactId: null,
    terminalOpen: false,
    terminalSandboxId: null,
    studioBoardId: null,
  });
};

const openShellThreadPrefilled = (
  get: IShellGet,
  set: IShellSet,
  threadId: string,
  text: string,
  nav: "thread" | "cos",
) => {
  const current = get();
  saveComposerDraft(current, threadId, text);
  set({
    activeNav: nav,
    activeThreadId: threadId,
    snapshot: null,
    composer: text,
    contextOpen: false,
    sidebarOpen: false,
    inviteOpen: false,
    inviteThreadId: null,
    inviteThreadTitle: null,
    newThreadOpen: false,
    newThreadProjectId: null,
    newThreadPurpose: null,
    pendingThreadIntent: null,
    studioOpen: false,
    studioArtifactId: null,
    terminalOpen: false,
    terminalSandboxId: null,
    studioBoardId: null,
  });
};

const openShellArtifact = (
  get: IShellGet,
  set: IShellSet,
  threadId: string,
  artifactId: string,
) => {
  set({
    activeNav: "thread",
    activeThreadId: threadId,
    snapshot: null,
    composer: composerDraftFor(get(), threadId),
    contextOpen: false,
    sidebarOpen: false,
    inviteOpen: false,
    inviteThreadId: null,
    inviteThreadTitle: null,
    newThreadOpen: false,
    newThreadProjectId: null,
    newThreadPurpose: null,
    pendingThreadIntent: null,
    studioOpen: true,
    studioArtifactId: artifactId,
    terminalOpen: false,
    terminalSandboxId: null,
    studioBoardId: null,
  });
};

const openShellBoard = (
  get: IShellGet,
  set: IShellSet,
  threadId: string,
  boardId: string,
) => {
  set({
    activeNav: "thread",
    activeThreadId: threadId,
    snapshot: null,
    composer: composerDraftFor(get(), threadId),
    contextOpen: false,
    sidebarOpen: false,
    inviteOpen: false,
    newThreadOpen: false,
    newThreadProjectId: null,
    studioOpen: true,
    studioArtifactId: null,
    studioBoardId: boardId,
    terminalOpen: false,
    terminalSandboxId: null,
  });
};

const applyStudioRoute = (
  current: IShellState,
  route: IShellRoute,
  patch: Partial<IShellState>,
) => {
  if (current.studioOpen !== route.studioOpen) {
    patch.studioOpen = route.studioOpen;
  }
  if (current.studioArtifactId !== route.studioArtifactId) {
    patch.studioArtifactId = route.studioArtifactId;
  }
  if (current.studioBoardId !== route.studioBoardId) {
    patch.studioBoardId = route.studioBoardId;
  }
};

const threadIntentPatch = (
  current: IShellState,
  route: IShellRoute,
): Partial<IShellState> => {
  const intent = current.pendingThreadIntent;
  if (
    !intent ||
    intent.threadId !== route.threadId ||
    route.view !== "thread"
  ) {
    return { pendingThreadIntent: null };
  }
  const patch: Partial<IShellState> = {
    pendingThreadIntent: null,
    contextOpen: Boolean(intent.context),
  };
  if (!intent.invite) return patch;
  patch.inviteOpen = true;
  patch.inviteThreadId = intent.invite.id;
  patch.inviteThreadTitle = intent.invite.title;
  return patch;
};

const threadRoutePatch = (
  current: IShellState,
  route: IShellRoute,
): Partial<IShellState> => ({
  activeThreadId: route.threadId,
  snapshot: null,
  composer: composerDraftFor(current, route.threadId),
  contextOpen: false,
  inviteOpen: false,
  inviteThreadId: null,
  inviteThreadTitle: null,
  newThreadOpen: false,
  newThreadProjectId: null,
  newThreadPurpose: null,
  ...threadIntentPatch(current, route),
});

const applyShellRoute = (
  get: IShellGet,
  set: IShellSet,
  route: IShellRoute,
) => {
  const current = get();
  if (!current.me) return;
  const patch: Partial<IShellState> = {};
  if (current.activeAccountId !== route.accountId) {
    patch.activeAccountId = route.accountId;
    patch.terminalOpen = false;
    patch.terminalSandboxId = null;
  }
  if (current.activeNav !== route.view) {
    patch.activeNav = route.view;
    patch.sidebarOpen = false;
  }
  if (current.activeThreadId !== route.threadId) {
    Object.assign(patch, threadRoutePatch(current, route));
    patch.terminalOpen = false;
    patch.terminalSandboxId = null;
  }
  applyStudioRoute(current, route, patch);
  if (Object.keys(patch).length > 0) set(patch);
};

const toggleStudio = (get: IShellGet, set: IShellSet) => {
  set({ studioOpen: !get().studioOpen });
};

const applyShellThreadEvent = (
  get: IShellGet,
  set: IShellSet,
  event: IThreadEvent,
) => {
  const snapshot = get().snapshot;
  if (!snapshot) return;
  const next = applyThreadEventToSnapshot(snapshot, event);
  if (next === snapshot) return;
  const home = get().home;
  const nextHome =
    next.thread !== snapshot.thread && home
      ? applyAccountEventToHome(home, {
          type: "thread.updated",
          thread: next.thread,
        })
      : home;
  if (
    event.type === "artifact.comment.created" ||
    event.type === "artifact.comment.updated"
  ) {
    set({
      snapshot: next,
      home: nextHome,
      commentsRevision: get().commentsRevision + 1,
    });
    return;
  }
  set({ snapshot: next, home: nextHome });
};

const applyAccountEventToSnapshot = (
  snapshot: IThreadSnapshot | null,
  event: IWorkspaceEvent,
) => {
  if (!snapshot) return snapshot;
  if (
    event.type === "thread.updated" &&
    event.thread.id === snapshot.thread.id
  ) {
    return { ...snapshot, thread: event.thread };
  }
  if (
    event.type === "thread.deleted" &&
    event.threadId === snapshot.thread.id
  ) {
    return null;
  }
  return snapshot;
};

const applyAccountListEvent = (
  get: IShellGet,
  set: IShellSet,
  event: IWorkspaceEvent,
) => {
  const me = get().me;
  if (event.type === "workspace.updated" && me) {
    set({
      me: {
        ...me,
        workspaces: me.workspaces.map(item =>
          item.id === event.workspace.id
            ? {
                ...item,
                name: event.workspace.name,
                imageUrl: event.workspace.imageUrl ?? null,
                ...(event.workspace.approvalPolicy
                  ? { approvalPolicy: event.workspace.approvalPolicy }
                  : {}),
                ...(event.workspace.defaultModelId
                  ? { defaultModelId: event.workspace.defaultModelId }
                  : {}),
                ...(event.workspace.defaultThinkingLevel
                  ? {
                      defaultThinkingLevel:
                        event.workspace.defaultThinkingLevel,
                    }
                  : {}),
              }
            : item,
        ),
      },
    });
  }
  if (event.type === "workspace.deleted") {
    apiRemoveAccount(get, set, event.workspaceId);
  }
  if (
    event.type === "invite.created" ||
    event.type === "invite.revoked" ||
    event.type === "team.changed"
  ) {
    set({ teamRevision: get().teamRevision + 1 });
  }
  if (setupRefreshEvent(event)) {
    set({ setupRevision: get().setupRevision + 1 });
  }
};

const SETUP_REFRESH_TYPES: Record<string, true> = {
  "project.created": true,
  "project.updated": true,
  "project.deleted": true,
  "thread.updated": true,
  "thread.deleted": true,
  "invite.created": true,
  "invite.revoked": true,
  "team.changed": true,
  "workspace.refresh": true,
};

const setupRefreshEvent = (event: IWorkspaceEvent) => {
  const refreshTypes: Record<string, true | undefined> = SETUP_REFRESH_TYPES;
  return Boolean(refreshTypes[event.type]);
};

const apiRemoveAccount = (
  get: IShellGet,
  set: IShellSet,
  accountId: string,
) => {
  const me = get().me;
  const home = get().home;
  set({
    me: me
      ? {
          ...me,
          workspaces: me.workspaces.filter(item => item.id !== accountId),
        }
      : null,
    home: home?.workspace.id === accountId ? null : home,
  });
};

const applyShellAccountEvent = (
  get: IShellGet,
  set: IShellSet,
  event: IWorkspaceEvent,
) => {
  const home = get().home;
  if (!home) return;
  applyAccountListEvent(get, set, event);
  const next = applyAccountEventToHome(home, event, {
    userId: get().me?.user.id ?? "",
    isPrincipal: home.role === "principal",
  });
  const snapshot = get().snapshot;
  const nextSnapshot = applyAccountEventToSnapshot(snapshot, event);
  if (next !== home || nextSnapshot !== snapshot) {
    set({
      ...(next !== home ? { home: next } : {}),
      ...(nextSnapshot !== snapshot ? { snapshot: nextSnapshot } : {}),
    });
  }
};

const markInboxRead = (
  get: IShellGet,
  set: IShellSet,
  threadId: string,
  through: number,
) => {
  const home = get().home;
  if (!home || (home.inboxReadThrough?.[threadId] ?? -1) >= through) return;
  set({
    home: {
      ...home,
      inboxReadThrough: { ...home.inboxReadThrough, [threadId]: through },
    },
  });
};

const addOptimistic = (
  get: IShellGet,
  set: IShellSet,
  message: IThreadMessage,
) => {
  const snapshot = get().snapshot;
  if (!snapshot) return;
  set({ snapshot: addOptimisticToSnapshot(snapshot, message) });
};

const removeMessage = (get: IShellGet, set: IShellSet, messageId: string) => {
  const snapshot = get().snapshot;
  if (!snapshot) return;
  set({ snapshot: removeMessageFromSnapshot(snapshot, messageId) });
};

const toggleSidebar = (get: IShellGet, set: IShellSet) => {
  set({ sidebarOpen: !get().sidebarOpen });
};

const toggleContext = (get: IShellGet, set: IShellSet) => {
  set({ contextOpen: !get().contextOpen });
};

const nextAccountHome = (
  home: IWorkspaceHome | null,
  workspace: IWorkspaceSummary,
) => {
  if (!home || home.workspace.id !== workspace.id) return home;
  return {
    ...home,
    workspace: {
      ...home.workspace,
      name: workspace.name,
      imageUrl: workspace.imageUrl ?? null,
      approvalPolicy: workspace.approvalPolicy ?? home.workspace.approvalPolicy,
      defaultModelId: workspace.defaultModelId ?? home.workspace.defaultModelId,
      defaultThinkingLevel:
        workspace.defaultThinkingLevel ?? home.workspace.defaultThinkingLevel,
    },
  };
};

const createAccountActions = (get: IShellGet, set: IShellSet) => ({
  setHome: (home: IShellState["home"]) =>
    set({ home: home && preserveInboxReads(get().home, home), loading: false }),
  setMe: (me: IMeResponse) => set({ me }),
  addAccount: (account: IWorkspaceSummary) => {
    const me = get().me;
    if (!me) return;
    set({ me: { ...me, workspaces: [...me.workspaces, account] } });
  },
  updateAccount: (account: IWorkspaceSummary) => {
    const me = get().me;
    const home = get().home;
    set({
      me: me
        ? {
            ...me,
            workspaces: me.workspaces.map(item =>
              item.id === account.id ? account : item,
            ),
          }
        : null,
      home: nextAccountHome(home, account),
    });
  },
  removeAccount: (accountId: string) => {
    const me = get().me;
    const home = get().home;
    set({
      me: me
        ? {
            ...me,
            workspaces: me.workspaces.filter(item => item.id !== accountId),
          }
        : null,
      home: home?.workspace.id === accountId ? null : home,
    });
  },
});

const openAccountSettings = (set: IShellSet) =>
  set({
    activeNav: "settings",
    activeThreadId: null,
    snapshot: null,
    sidebarOpen: false,
  });

const createAccountNavigationActions = (get: IShellGet, set: IShellSet) => ({
  selectAccount: (accountId: string) => selectShellAccount(get, set, accountId),
  selectNav: (nav: IShellNavItem) => selectShellNav(get, set, nav),
  openThread: (threadId: string) => openShellThread(get, set, threadId),
  openSharedThread: (threadId: string) => openShellThread(get, set, threadId),
  openThreadSettings: (threadId: string) =>
    set({
      activeNav: "thread-settings",
      activeThreadId: threadId,
      snapshot: null,
      composer: "",
      contextOpen: false,
      sidebarOpen: false,
      inviteOpen: false,
      newThreadOpen: false,
      newThreadProjectId: null,
      studioOpen: false,
      studioArtifactId: null,
      terminalOpen: false,
      terminalSandboxId: null,
      studioBoardId: null,
    }),
  openThreadPrefilled: (
    threadId: string,
    text: string,
    nav: "thread" | "cos" = "thread",
  ) => openShellThreadPrefilled(get, set, threadId, text, nav),
  openArtifact: (threadId: string, artifactId: string) =>
    openShellArtifact(get, set, threadId, artifactId),
  openBoard: (threadId: string, boardId: string) =>
    openShellBoard(get, set, threadId, boardId),
});

const createOverlayActions = (get: IShellGet, set: IShellSet) => ({
  openInvite: (thread?: IInviteTarget) => {
    const current = get().snapshot?.thread;
    const target =
      thread ?? (current ? { id: current.id, title: current.title } : null);
    set({
      inviteOpen: true,
      inviteThreadId: target?.id ?? null,
      inviteThreadTitle: target?.title ?? null,
      sidebarOpen: false,
    });
  },
  closeInvite: () =>
    set({ inviteOpen: false, inviteThreadId: null, inviteThreadTitle: null }),
  openNewThread: (
    projectId: string | null = null,
    purpose: ISetupThreadPurpose | null = null,
  ) =>
    set({
      newThreadOpen: true,
      newThreadProjectId: projectId,
      newThreadPurpose: purpose,
      sidebarOpen: false,
    }),
  closeNewThread: () =>
    set({
      newThreadOpen: false,
      newThreadProjectId: null,
      newThreadPurpose: null,
    }),
  openNewAccount: () => set({ newAccountOpen: true, sidebarOpen: false }),
  closeNewAccount: () => set({ newAccountOpen: false }),
  openAccountSettings: () => openAccountSettings(set),
  closeSidebar: () => set({ sidebarOpen: false }),
});

const createSetupActions = (get: IShellGet, set: IShellSet) => ({
  queueThreadIntent: (intent: IThreadIntent) =>
    set({ pendingThreadIntent: intent }),
  requestComposerFocus: (threadId: string) =>
    set({ focusComposerThreadId: threadId }),
  clearComposerFocus: () => set({ focusComposerThreadId: null }),
  bumpSetupRevision: () => set({ setupRevision: get().setupRevision + 1 }),
});

const createComposerActions = (get: IShellGet, set: IShellSet) => ({
  setComposer: (composer: string) => {
    set({ composer });
    const state = get();
    saveComposerDraft(state, state.activeThreadId, composer);
  },
  restoreComposerDraft: (
    workspaceId: string,
    threadId: string,
    text: string,
  ) => {
    const state = get();
    writeDraft(state, workspaceId, threadId, text);
    if (
      state.activeThreadId === threadId &&
      threadWorkspaceId(state, threadId) === workspaceId
    ) {
      set({ composer: text });
    }
  },
});

const createViewActions = (get: IShellGet, set: IShellSet) => ({
  hydrate: (input: IShellHydrateInput) => hydrateShell(set, input),
  markInboxRead: (threadId: string, through: number) =>
    markInboxRead(get, set, threadId, through),
  setSnapshot: (snapshot: IShellState["snapshot"]) =>
    set(snapshotPatch(get(), snapshot)),
  setLoading: (loading: boolean) => set({ loading }),
  setError: (error: string | null) => set({ error, loading: false }),
  setSignedOut: () => markSignedOut(set),
  applyRoute: (route: IShellRoute) => applyShellRoute(get, set, route),
  toggleStudio: () => toggleStudio(get, set),
  closeStudio: () => set({ studioOpen: false }),
  selectStudioArtifact: (artifactId: string | null) =>
    set({ studioArtifactId: artifactId, studioBoardId: null }),
  selectStudioBoard: (boardId: string | null) =>
    set({ studioBoardId: boardId, studioArtifactId: null }),
  applyThreadEvent: (event: IThreadEvent) =>
    applyShellThreadEvent(get, set, event),
  applyAccountEvent: (event: IWorkspaceEvent) =>
    applyShellAccountEvent(get, set, event),
  addOptimisticMessage: (message: IThreadMessage) =>
    addOptimistic(get, set, message),
  removeMessage: (messageId: string) => removeMessage(get, set, messageId),
  toggleSidebar: () => toggleSidebar(get, set),
  toggleSidebarCollapsed: () =>
    set({ sidebarCollapsed: !get().sidebarCollapsed }),
  setSidebarWidth: (width: number) =>
    set({ sidebarWidth: clampSidebarWidth(width) }),
  toggleContext: () => toggleContext(get, set),
  closeContext: () => set({ contextOpen: false }),
  setContextWidth: (width: number) =>
    set({ contextWidth: clampContextWidth(width) }),
  setStudioWidth: (width: number) =>
    set({ studioWidth: clampStudioWidth(width) }),
  openTerminal: (sandboxId: string) =>
    set({ terminalOpen: true, terminalSandboxId: sandboxId }),
  closeTerminal: () => set({ terminalOpen: false, terminalSandboxId: null }),
  setTerminalHeight: (height: number) =>
    set({ terminalHeight: clampTerminalHeight(height) }),
});

export const createShellActions = (get: IShellGet, set: IShellSet) => ({
  ...createAccountActions(get, set),
  ...createAccountNavigationActions(get, set),
  ...createOverlayActions(get, set),
  ...createSetupActions(get, set),
  ...createComposerActions(get, set),
  ...createViewActions(get, set),
});
