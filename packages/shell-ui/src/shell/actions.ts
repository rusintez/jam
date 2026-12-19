import type {
  IMeResponse,
  IThreadEvent,
  IThreadMessage,
  IThreadSnapshot,
  IWorkspaceEvent,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import { applyWorkspaceEventToHome } from "./engine/home";
import {
  addOptimisticToSnapshot,
  applyThreadEventToSnapshot,
  removeMessageFromSnapshot,
} from "./engine/snapshot";
import type { IShellNavItem } from "./engine/permissions";
import { clampSidebarWidth } from "./engine/sidebar";
import { clampContextWidth } from "./engine/context";
import { clampStudioWidth } from "./engine/studio";
import type { IShellRoute } from "./engine/routes";
import type { IShellHydrateInput, IShellState } from "./model/types";

export type IShellGet = () => IShellState;
export type IShellSet = (patch: Partial<IShellState>) => void;

const hydrateShell = (set: IShellSet, input: IShellHydrateInput) => {
  set({
    me: input.me,
    home: input.home,
    activeWorkspaceId: input.home.workspace.id,
    activeNav: "inbox",
    activeThreadId: null,
    snapshot: null,
    composer: "",
    inviteOpen: false,
    newThreadOpen: false,
    newWorkspaceOpen: false,
    sidebarOpen: false,
    contextOpen: false,
    studioOpen: false,
    studioArtifactId: null,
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
    activeWorkspaceId: null,
    activeNav: "inbox",
    activeThreadId: null,
    composer: "",
    inviteOpen: false,
    newThreadOpen: false,
    newWorkspaceOpen: false,
    sidebarOpen: false,
    contextOpen: false,
    studioOpen: false,
    studioArtifactId: null,
    loading: false,
    signedOut: true,
    error: null,
  });
};

const selectShellWorkspace = (
  get: IShellGet,
  set: IShellSet,
  workspaceId: string,
) => {
  if (get().home?.workspace.id === workspaceId) return;
  set({
    activeWorkspaceId: workspaceId,
    activeNav: "inbox",
    activeThreadId: null,
    snapshot: null,
    composer: "",
    sidebarOpen: false,
    inviteOpen: false,
    newThreadOpen: false,
    studioOpen: false,
    studioArtifactId: null,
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
  });
};

const openShellThread = (set: IShellSet, threadId: string) => {
  set({
    activeNav: "thread",
    activeThreadId: threadId,
    snapshot: null,
    composer: "",
    contextOpen: false,
    sidebarOpen: false,
    inviteOpen: false,
    newThreadOpen: false,
    studioOpen: false,
    studioArtifactId: null,
  });
};

const openShellArtifact = (
  set: IShellSet,
  threadId: string,
  artifactId: string,
) => {
  set({
    activeNav: "thread",
    activeThreadId: threadId,
    snapshot: null,
    composer: "",
    contextOpen: false,
    sidebarOpen: false,
    inviteOpen: false,
    newThreadOpen: false,
    studioOpen: true,
    studioArtifactId: artifactId,
  });
};

const applyShellRoute = (
  get: IShellGet,
  set: IShellSet,
  route: IShellRoute,
) => {
  const current = get();
  if (!current.me) return;
  const patch: Partial<IShellState> = {};
  if (current.activeWorkspaceId !== route.workspaceId) {
    patch.activeWorkspaceId = route.workspaceId;
  }
  if (current.activeNav !== route.view) {
    patch.activeNav = route.view;
    patch.sidebarOpen = false;
  }
  if (current.activeThreadId !== route.threadId) {
    patch.activeThreadId = route.threadId;
    patch.snapshot = null;
    patch.composer = "";
    patch.contextOpen = false;
    patch.inviteOpen = false;
    patch.newThreadOpen = false;
  }
  if (current.studioOpen !== route.studioOpen) {
    patch.studioOpen = route.studioOpen;
  }
  if (current.studioArtifactId !== route.studioArtifactId) {
    patch.studioArtifactId = route.studioArtifactId;
  }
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
      ? applyWorkspaceEventToHome(home, {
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

const applyWorkspaceEventToSnapshot = (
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

const applyWorkspaceEventToAccount = (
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
    apiRemoveWorkspace(get, set, event.workspaceId);
  }
  if (
    event.type === "invite.created" ||
    event.type === "invite.revoked" ||
    event.type === "team.changed"
  ) {
    set({ teamRevision: get().teamRevision + 1 });
  }
};

const apiRemoveWorkspace = (
  get: IShellGet,
  set: IShellSet,
  workspaceId: string,
) => {
  const me = get().me;
  const home = get().home;
  set({
    me: me
      ? {
          ...me,
          workspaces: me.workspaces.filter(item => item.id !== workspaceId),
        }
      : null,
    home: home?.workspace.id === workspaceId ? null : home,
  });
};

const applyShellWorkspaceEvent = (
  get: IShellGet,
  set: IShellSet,
  event: IWorkspaceEvent,
) => {
  const home = get().home;
  if (!home) return;
  applyWorkspaceEventToAccount(get, set, event);
  const next = applyWorkspaceEventToHome(home, event, {
    userId: get().me?.user.id ?? "",
    isPrincipal: home.role === "principal",
  });
  const snapshot = get().snapshot;
  const nextSnapshot = applyWorkspaceEventToSnapshot(snapshot, event);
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

const nextWorkspaceHome = (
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

const createWorkspaceActions = (get: IShellGet, set: IShellSet) => ({
  setMe: (me: IMeResponse) => set({ me }),
  addWorkspace: (workspace: IWorkspaceSummary) => {
    const me = get().me;
    if (!me) return;
    set({ me: { ...me, workspaces: [...me.workspaces, workspace] } });
  },
  updateWorkspace: (workspace: IWorkspaceSummary) => {
    const me = get().me;
    const home = get().home;
    set({
      me: me
        ? {
            ...me,
            workspaces: me.workspaces.map(item =>
              item.id === workspace.id ? workspace : item,
            ),
          }
        : null,
      home: nextWorkspaceHome(home, workspace),
    });
  },
  removeWorkspace: (workspaceId: string) => {
    const me = get().me;
    const home = get().home;
    set({
      me: me
        ? {
            ...me,
            workspaces: me.workspaces.filter(item => item.id !== workspaceId),
          }
        : null,
      home: home?.workspace.id === workspaceId ? null : home,
    });
  },
});

const openWorkspaceSettings = (set: IShellSet) =>
  set({
    activeNav: "settings",
    activeThreadId: null,
    snapshot: null,
    sidebarOpen: false,
  });

export const createShellActions = (get: IShellGet, set: IShellSet) => ({
  ...createWorkspaceActions(get, set),
  hydrate: (input: IShellHydrateInput) => hydrateShell(set, input),
  setHome: (home: IShellState["home"]) => set({ home, loading: false }),
  markInboxRead: (threadId: string, through: number) =>
    markInboxRead(get, set, threadId, through),
  setSnapshot: (snapshot: IShellState["snapshot"]) =>
    set({ snapshot, loading: false }),
  setLoading: (loading: boolean) => set({ loading }),
  setError: (error: string | null) => set({ error, loading: false }),
  setSignedOut: () => markSignedOut(set),
  applyRoute: (route: IShellRoute) => applyShellRoute(get, set, route),
  selectWorkspace: (workspaceId: string) =>
    selectShellWorkspace(get, set, workspaceId),
  selectNav: (nav: IShellNavItem) => selectShellNav(get, set, nav),
  openThread: (threadId: string) => openShellThread(set, threadId),
  openArtifact: (threadId: string, artifactId: string) =>
    openShellArtifact(set, threadId, artifactId),
  toggleStudio: () => toggleStudio(get, set),
  closeStudio: () => set({ studioOpen: false }),
  selectStudioArtifact: (artifactId: string | null) =>
    set({ studioArtifactId: artifactId }),
  applyThreadEvent: (event: IThreadEvent) =>
    applyShellThreadEvent(get, set, event),
  applyWorkspaceEvent: (event: IWorkspaceEvent) =>
    applyShellWorkspaceEvent(get, set, event),
  addOptimisticMessage: (message: IThreadMessage) =>
    addOptimistic(get, set, message),
  removeMessage: (messageId: string) => removeMessage(get, set, messageId),
  setComposer: (composer: string) => set({ composer }),
  toggleSidebar: () => toggleSidebar(get, set),
  toggleSidebarCollapsed: () =>
    set({ sidebarCollapsed: !get().sidebarCollapsed }),
  setSidebarWidth: (width: number) =>
    set({ sidebarWidth: clampSidebarWidth(width) }),
  toggleContext: () => toggleContext(get, set),
  toggleContextCollapsed: () =>
    set({ contextCollapsed: !get().contextCollapsed }),
  setContextWidth: (width: number) =>
    set({ contextWidth: clampContextWidth(width) }),
  setStudioWidth: (width: number) =>
    set({ studioWidth: clampStudioWidth(width) }),
  openInvite: () => set({ inviteOpen: true }),
  closeInvite: () => set({ inviteOpen: false }),
  openNewThread: () => set({ newThreadOpen: true, sidebarOpen: false }),
  closeNewThread: () => set({ newThreadOpen: false }),
  openNewWorkspace: () => set({ newWorkspaceOpen: true, sidebarOpen: false }),
  closeNewWorkspace: () => set({ newWorkspaceOpen: false }),
  openWorkspaceSettings: () => openWorkspaceSettings(set),
});
