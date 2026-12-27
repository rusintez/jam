import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  type Location,
  type NavigateFunction,
} from "react-router-dom";
import { shell } from "../shell";
import {
  legacyDeepLinkPath,
  parseShellRoute,
  removeStudioSearch,
  accountCosPath,
  accountInboxPath,
  accountPathForNav,
  accountSettingsPath,
  accountThreadPath,
  accountThreadSettingsPath,
  type IShellRoute,
} from "../engine/routes";
import type { useShellController } from "./use-shell-controller";
import { AuthScreen } from "./AuthScreen";
import { DriveView } from "./DriveView";
import { InboxView } from "./InboxView";
import { InviteAccept } from "./InviteAccept";
import { LibraryView } from "./LibraryView";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { ShellLayout } from "./ShellLayout";
import { ShellViewContext, useShellView } from "./shell-view-context";
import { MentionDirectoryProvider } from "./mentions/mention-directory";
import { AccountSettingsView } from "./settings/AccountSettingsView";
import { ThreadSettingsView } from "./thread/ThreadSettingsView";
import { ThreadView } from "./thread/ThreadView";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];
export type ShellController = ReturnType<typeof useShellController>;

export const ShellControllerContext =
  React.createContext<ShellController | null>(null);
const ShellStateContext = React.createContext<ShellState | null>(null);

export const useShellStateValue = () => {
  const state = React.useContext(ShellStateContext);
  if (!state) throw new Error("Shell state context is missing");
  return state;
};

export const ShellStateProvider = ShellStateContext.Provider;

export const useShellControllerContext = () => {
  const value = React.useContext(ShellControllerContext);
  if (!value) throw new Error("Shell controller context is missing");
  return value;
};

function ShellLoading() {
  return (
    <div className="shell-empty-state">
      <span className="shell-spinner" aria-hidden="true" />
      <p>
        <Shimmer>Loading account…</Shimmer>
      </p>
    </div>
  );
}

const studioQuery = (search: string) => {
  const params = new URLSearchParams(search);
  params.delete("artifact");
  params.delete("board");
  params.delete("studio");
  params.delete("studioVersion");
  params.delete("comment");
  return params;
};

const navigateStudio = (
  navigate: NavigateFunction,
  location: Location,
  params: URLSearchParams,
  replace = false,
) => {
  const query = params.toString();
  navigate(
    { pathname: location.pathname, search: query ? `?${query}` : "" },
    { replace },
  );
};

const studioApi = (
  state: ShellState,
  navigate: NavigateFunction,
  location: Location,
) => ({
  toggleStudio: () => {
    const params = studioQuery(location.search);
    if (state.studioOpen) navigateStudio(navigate, location, params);
    else {
      params.set("studio", "1");
      navigateStudio(navigate, location, params);
    }
  },
  closeStudio: () =>
    navigate({
      pathname: location.pathname,
      search: removeStudioSearch(location.search),
    }),
  selectStudioArtifact: (artifactId: string | null) => {
    const params = studioQuery(location.search);
    if (artifactId) params.set("artifact", artifactId);
    else params.set("studio", "1");
    navigateStudio(navigate, location, params, true);
  },
  selectStudioBoard: (boardId: string | null) => {
    const params = studioQuery(location.search);
    if (boardId) params.set("board", boardId);
    else params.set("studio", "1");
    navigateStudio(navigate, location, params, true);
  },
});

const createRoutedApi = (
  api: ShellApi,
  state: ShellState,
  navigate: NavigateFunction,
  location: Location,
): ShellApi => {
  const accountId = state.activeAccountId ?? state.home?.workspace.id ?? "";
  return {
    ...api,
    ...studioApi(state, navigate, location),
    selectAccount: (id: string) => navigate(accountInboxPath(id)),
    openAccountSettings: () => {
      if (accountId) navigate(accountSettingsPath(accountId));
    },
    selectNav: nav => {
      if (accountId) navigate(accountPathForNav(accountId, nav));
    },
    openThread: id => {
      if (accountId) navigate(accountThreadPath(accountId, id));
    },
    openSharedThread: threadId => {
      if (accountId) navigate(accountThreadPath(accountId, threadId));
    },
    openThreadSettings: id => {
      if (accountId) navigate(accountThreadSettingsPath(accountId, id));
    },
    openThreadPrefilled: (threadId, text, nav = "thread") => {
      api.openThreadPrefilled(threadId, text, nav);
      if (!accountId) return;
      navigate(
        nav === "cos"
          ? accountCosPath(accountId)
          : accountThreadPath(accountId, threadId),
      );
    },
    openArtifact: (threadId, artifactId) => {
      if (!accountId) return;
      navigate(accountThreadPath(accountId, threadId, { artifactId }));
    },
    openBoard: (threadId, boardId) => {
      if (!accountId) return;
      navigate(accountThreadPath(accountId, threadId, { boardId }));
    },
  };
};

const routeMatches = (
  state: ShellState,
  route: IShellRoute,
  threadId: string | null,
) =>
  state.activeAccountId === route.accountId &&
  state.activeNav === route.view &&
  state.activeThreadId === threadId &&
  state.studioOpen === route.studioOpen &&
  state.studioArtifactId === route.studioArtifactId &&
  state.studioBoardId === route.studioBoardId;

const useRouteSync = (
  controller: ShellController,
  state: ShellState,
  accountId: string,
) => {
  const { pathname, search } = useLocation();
  const parsed = React.useMemo(
    () => parseShellRoute(pathname, search),
    [pathname, search],
  );
  const route = React.useMemo<IShellRoute>(
    () =>
      parsed ?? {
        accountId,
        view: "inbox",
        threadId: null,
        studioOpen: false,
        studioArtifactId: null,
        studioBoardId: null,
      },
    [parsed, accountId],
  );
  const threadId =
    route.view === "cos" ? (state.home?.cosThreadId ?? null) : route.threadId;
  React.useEffect(() => {
    if (!state.me) return;
    const target: IShellRoute = { ...route, threadId };
    if (!routeMatches(state, target, threadId)) {
      controller.api.applyRoute(target);
    }
  }, [controller.api, route, state, threadId]);
};

function AccountShell({
  controller,
  state,
  accountId,
}: {
  controller: ShellController;
  state: ShellState;
  accountId: string;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  useRouteSync(controller, state, accountId);
  const api = createRoutedApi(controller.api, state, navigate, location);
  const view = {
    state,
    api,
    transport: controller.transport,
    onSend: controller.onSend,
    onCancelRun: controller.onCancelRun,
    onCreateSandbox: controller.onCreateSandbox,
    onLinkSandbox: controller.onLinkSandbox,
  };
  return (
    <ShellViewContext.Provider value={view}>
      <MentionDirectoryProvider state={state} transport={controller.transport}>
        <ShellLayout
          state={state}
          api={api}
          transport={controller.transport}
          onInvite={controller.onInvite}
          onSignOut={controller.onSignOut}
          onCreateThread={controller.onCreateThread}
          onCreateAccount={controller.onCreateAccount}
          onCreateSandbox={controller.onCreateSandbox}
          onLinkSandbox={controller.onLinkSandbox}
        />
      </MentionDirectoryProvider>
    </ShellViewContext.Provider>
  );
}

function AccountGate({
  controller,
  state,
}: {
  controller: ShellController;
  state: ShellState;
}) {
  const { accountId = "" } = useParams();
  return (
    <AccountShell controller={controller} state={state} accountId={accountId} />
  );
}

export function ShellGate() {
  const controller = useShellControllerContext();
  const state = useShellStateValue();
  if (state.signedOut) {
    return <AuthScreen transport={controller.transport} />;
  }
  return <AccountGate controller={controller} state={state} />;
}

function RootRedirect({ state }: { state: ShellState }) {
  const location = useLocation();
  const accountId = state.home?.workspace.id ?? "";
  if (!accountId) return <ShellLoading />;
  return (
    <Navigate to={legacyDeepLinkPath(location.search, accountId)} replace />
  );
}

export function RootGate() {
  const controller = useShellControllerContext();
  const state = useShellStateValue();
  if (state.signedOut) return <AuthScreen transport={controller.transport} />;
  if (state.loading || !state.home) return <ShellLoading />;
  return <RootRedirect state={state} />;
}

export function InviteRoute() {
  const controller = useShellControllerContext();
  const { token = "" } = useParams();
  let decoded = token;
  try {
    decoded = decodeURIComponent(token);
  } catch {
    // Keep raw token.
  }
  return <InviteAccept transport={controller.transport} token={decoded} />;
}

export function InboxRoute() {
  const { state, api, transport } = useShellView();
  return <InboxView state={state} api={api} transport={transport} />;
}

export function CosRoute() {
  const view = useShellView();
  return (
    <ThreadView
      state={view.state}
      api={view.api}
      transport={view.transport}
      onSend={view.onSend}
      onCancelRun={view.onCancelRun}
    />
  );
}

export function ThreadRoute() {
  const view = useShellView();
  return (
    <ThreadView
      state={view.state}
      api={view.api}
      transport={view.transport}
      onSend={view.onSend}
      onCancelRun={view.onCancelRun}
    />
  );
}

export function ThreadSettingsRoute() {
  const { state, api, transport, onCreateSandbox, onLinkSandbox } =
    useShellView();
  return (
    <ThreadSettingsView
      state={state}
      api={api}
      transport={transport}
      onCreateSandbox={onCreateSandbox}
      onLinkSandbox={onLinkSandbox}
    />
  );
}

export function DriveRoute() {
  const { state, api, transport } = useShellView();
  return <DriveView state={state} api={api} transport={transport} />;
}

export function LibraryRoute() {
  const { state, api, transport, onCreateSandbox } = useShellView();
  const location = useLocation();
  return (
    <LibraryView
      key={location.search}
      state={state}
      api={api}
      transport={transport}
      onCreateSandbox={onCreateSandbox}
    />
  );
}

export function AccountSettingsRoute() {
  const { state, api, transport } = useShellView();
  return (
    <AccountSettingsView
      key={state.home?.workspace.id ?? "none"}
      state={state}
      api={api}
      transport={transport}
    />
  );
}

export function AccountFallback() {
  const { accountId = "" } = useParams();
  return <Navigate to={accountInboxPath(accountId)} replace />;
}

export function LegacyAccountRedirect() {
  const location = useLocation();
  return (
    <Navigate
      to={{
        pathname: location.pathname.replace(/^\/w(?=\/|$)/, "/a"),
        search: location.search,
        hash: location.hash,
      }}
      replace
    />
  );
}
