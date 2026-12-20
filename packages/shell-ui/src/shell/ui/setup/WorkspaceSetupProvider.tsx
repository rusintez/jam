import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { useNavigate, type NavigateFunction } from "react-router-dom";
import type {
  ISetupAction,
  ISetupActionId,
  IThreadSummary,
  IWorkspaceSetup,
} from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import { capabilitiesForAccount } from "../../engine/permissions";
import { eligibleInviteThreads, setupActionFor } from "../../engine/setup";
import { accountSettingsPath } from "../../engine/routes";
import type { IShellTransport } from "../../transport/types";
import { focusProjectInSidebar, openProjectDialog } from "../ui-events";
import {
  useSetupLoader,
  useSetupWriter,
  type ISetupLoader,
  type ISetupUpdate,
} from "./useWorkspaceSetupData";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

export type IWorkspaceSetupContextValue = {
  summary: IWorkspaceSetup | null;
  loading: boolean;
  busy: boolean;
  error: string;
  invitePicker: readonly IThreadSummary[] | null;
  refresh: () => Promise<IWorkspaceSetup | null>;
  hide: () => Promise<void>;
  restore: () => Promise<void>;
  toggleCollapsed: () => Promise<void>;
  skip: (id: ISetupActionId) => Promise<void>;
  restoreAction: (id: ISetupActionId) => Promise<void>;
  perform: (id: ISetupActionId) => Promise<void>;
  pickInviteThread: (threadId: string) => void;
  closeInvitePicker: () => void;
};

const WorkspaceSetupContext =
  React.createContext<IWorkspaceSetupContextValue | null>(null);

export const useWorkspaceSetup = () => {
  const context = React.useContext(WorkspaceSetupContext);
  if (!context) throw new Error("Workspace setup context is missing");
  return context;
};

export const useWorkspaceSetupOptional = () =>
  React.useContext(WorkspaceSetupContext);

const openCompletedInvite = (
  api: ShellApi,
  threads: readonly IThreadSummary[],
  action: ISetupAction,
) => {
  if (!action.threadId) return false;
  if (action.linkReady) {
    const thread = threads.find(item => item.id === action.threadId);
    api.openInvite({
      id: action.threadId,
      title: thread?.title ?? "this thread",
    });
    return true;
  }
  api.queueThreadIntent({ threadId: action.threadId, context: true });
  api.openThread(action.threadId);
  return true;
};

const useInviteFlow = (
  api: ShellApi,
  threads: readonly IThreadSummary[],
  activeThread: IThreadSummary | null | undefined,
) => {
  const [invitePicker, setInvitePicker] = React.useState<
    readonly IThreadSummary[] | null
  >(null);
  const openPendingInvite = React.useCallback(() => {
    const eligible = eligibleInviteThreads(threads);
    const activeEligible =
      activeThread &&
      activeThread.kind === "thread" &&
      !activeThread.readOnly &&
      eligible.some(thread => thread.id === activeThread.id);
    if (activeEligible && activeThread) {
      api.openInvite({ id: activeThread.id, title: activeThread.title });
      return;
    }
    if (eligible.length === 1) {
      api.openInvite({ id: eligible[0].id, title: eligible[0].title });
      return;
    }
    if (eligible.length > 1) {
      api.closeSidebar();
      setInvitePicker(eligible);
      return;
    }
    api.openNewThread(null, "invite");
  }, [activeThread, api, threads]);
  const openInviteFlow = React.useCallback(
    (action: ISetupAction) => {
      if (action.status === "completed") {
        if (openCompletedInvite(api, threads, action)) return;
      }
      openPendingInvite();
    },
    [api, openPendingInvite, threads],
  );
  const pickInviteThread = React.useCallback(
    (threadId: string) => {
      const thread = invitePicker?.find(item => item.id === threadId);
      setInvitePicker(null);
      if (thread) api.openInvite({ id: thread.id, title: thread.title });
    },
    [api, invitePicker],
  );
  const closeInvitePicker = React.useCallback(() => setInvitePicker(null), []);
  return { openInviteFlow, invitePicker, pickInviteThread, closeInvitePicker };
};

const performThread = (api: ShellApi, action: ISetupAction) => {
  if (action.status === "completed" && action.threadId) {
    api.openThread(action.threadId);
    return;
  }
  api.openNewThread(null, "thread");
};

const performProject = (api: ShellApi, action: ISetupAction) => {
  if (action.status === "completed" && action.projectId) {
    focusProjectInSidebar(action.projectId);
    return;
  }
  api.closeSidebar();
  openProjectDialog({ kind: "new", setup: true });
};

const performBrand = (
  navigate: NavigateFunction,
  accountId: string,
  action: ISetupAction,
) => {
  if (!accountId) return;
  const focus = action.status === "completed" ? "edit" : "url";
  navigate(
    `${accountSettingsPath(accountId)}?section=company-guide&focus=${focus}`,
  );
};

const useSetupPerform = (
  api: ShellApi,
  loader: ISetupLoader,
  openInviteFlow: (action: ISetupAction) => void,
  accountId: string,
) => {
  const navigate = useNavigate();
  const { refresh, summaryRef } = loader;
  return React.useCallback(
    async (id: ISetupActionId) => {
      const latest = await refresh();
      const summary = latest ?? summaryRef.current;
      if (!summary) return;
      const action = setupActionFor(summary, id);
      if (!action) return;
      if (id === "thread") performThread(api, action);
      else if (id === "project") performProject(api, action);
      else if (id === "brand") performBrand(navigate, accountId, action);
      else openInviteFlow(action);
    },
    [accountId, api, navigate, openInviteFlow, refresh, summaryRef],
  );
};

const useSetupPreferences = (
  loader: ISetupLoader,
  update: (patch: ISetupUpdate) => Promise<IWorkspaceSetup | null>,
) => {
  const { refresh, summaryRef } = loader;
  const restore = React.useCallback(async () => {
    await refresh();
    await update({ hidden: false, collapsed: false });
  }, [refresh, update]);
  const hide = React.useCallback(async () => {
    await update({ hidden: true });
  }, [update]);
  const toggleCollapsed = React.useCallback(async () => {
    const current = summaryRef.current;
    if (!current) return;
    if (current.collapsed) void refresh();
    await update({ collapsed: !current.collapsed });
  }, [refresh, summaryRef, update]);
  const skip = React.useCallback(
    async (id: ISetupActionId) => {
      await update({ skip: id });
    },
    [update],
  );
  const restoreAction = React.useCallback(
    async (id: ISetupActionId) => {
      await update({ restore: id });
    },
    [update],
  );
  return { restore, hide, toggleCollapsed, skip, restoreAction };
};

const setupScopeOf = (state: ShellState, transport: IShellTransport) => {
  const workspaceId = state.home?.workspace.id ?? "";
  const principal = capabilitiesForAccount(state.me, state.home).principal;
  return {
    workspaceId,
    enabled: Boolean(workspaceId && principal && transport.getWorkspaceSetup),
    accountId: state.activeAccountId ?? workspaceId,
    threads: state.home?.threads ?? [],
  };
};

const useSetupContextValue = (
  state: ShellState,
  api: ShellApi,
  transport: IShellTransport,
) => {
  const scope = setupScopeOf(state, transport);
  const loaded = useSetupLoader(
    transport,
    scope.workspaceId,
    scope.enabled,
    state.setupRevision,
  );
  const writer = useSetupWriter(
    transport,
    scope.workspaceId,
    scope.enabled,
    loaded,
  );
  const invite = useInviteFlow(api, scope.threads, state.snapshot?.thread);
  const perform = useSetupPerform(
    api,
    loaded,
    invite.openInviteFlow,
    scope.accountId,
  );
  const preferences = useSetupPreferences(loaded, writer.update);
  return {
    summary: loaded.summary,
    loading: loaded.loading,
    busy: writer.busy,
    error: loaded.error,
    refresh: loaded.refresh,
    perform,
    invitePicker: invite.invitePicker,
    pickInviteThread: invite.pickInviteThread,
    closeInvitePicker: invite.closeInvitePicker,
    ...preferences,
  };
};

function WorkspaceSetupRuntime({
  state,
  api,
  transport,
  children,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  children: React.ReactNode;
}) {
  const value = useSetupContextValue(state, api, transport);
  return (
    <WorkspaceSetupContext.Provider value={value}>
      {children}
    </WorkspaceSetupContext.Provider>
  );
}

export function WorkspaceSetupProvider({
  state,
  api,
  transport,
  children,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  children: React.ReactNode;
}) {
  const key = `${state.home?.workspace.id ?? ""}:${state.me?.user.id ?? ""}`;
  return (
    <WorkspaceSetupRuntime
      key={key}
      state={state}
      api={api}
      transport={transport}
    >
      {children}
    </WorkspaceSetupRuntime>
  );
}
