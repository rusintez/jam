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
  workspaceInboxPath,
  workspacePathForNav,
  workspaceSettingsPath,
  workspaceThreadPath,
  type IShellRoute,
} from "../engine/routes";
import type { useShellController } from "./use-shell-controller";
import { AuthScreen } from "./AuthScreen";
import { DriveView } from "./DriveView";
import { InboxView } from "./InboxView";
import { InviteAccept } from "./InviteAccept";
import { LibraryView } from "./LibraryView";
import { ShellLayout } from "./ShellLayout";
import { ShellViewContext, useShellView } from "./shell-view-context";
import { WorkspaceSettingsView } from "./settings/WorkspaceSettingsView";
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
      <p>Loading workspace…</p>
    </div>
  );
}

const studioQuery = (search: string) => {
  const params = new URLSearchParams(search);
  params.delete("artifact");
  params.delete("studio");
  params.delete("studioVersion");
  return params;
};

const navigateStudio = (
  navigate: NavigateFunction,
  location: Location,
  params: URLSearchParams,
) => {
  const query = params.toString();
  navigate({ pathname: location.pathname, search: query ? `?${query}` : "" });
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
    navigateStudio(navigate, location, params);
  },
});

const createRoutedApi = (
  api: ShellApi,
  state: ShellState,
  navigate: NavigateFunction,
  location: Location,
): ShellApi => {
  const workspaceId = state.activeWorkspaceId ?? state.home?.workspace.id ?? "";
  return {
    ...api,
    ...studioApi(state, navigate, location),
    selectWorkspace: (id: string) => navigate(workspaceInboxPath(id)),
    openWorkspaceSettings: () => {
      if (workspaceId) navigate(workspaceSettingsPath(workspaceId));
    },
    selectNav: nav => {
      if (workspaceId) navigate(workspacePathForNav(workspaceId, nav));
    },
    openThread: id => {
      if (workspaceId) navigate(workspaceThreadPath(workspaceId, id));
    },
    openArtifact: (threadId, artifactId) => {
      if (!workspaceId) return;
      navigate(workspaceThreadPath(workspaceId, threadId, { artifactId }));
    },
  };
};

const routeMatches = (
  state: ShellState,
  route: IShellRoute,
  threadId: string | null,
) =>
  state.activeWorkspaceId === route.workspaceId &&
  state.activeNav === route.view &&
  state.activeThreadId === threadId &&
  state.studioOpen === route.studioOpen &&
  state.studioArtifactId === route.studioArtifactId;

const useRouteSync = (
  controller: ShellController,
  state: ShellState,
  workspaceId: string,
) => {
  const { pathname, search } = useLocation();
  const parsed = React.useMemo(
    () => parseShellRoute(pathname, search),
    [pathname, search],
  );
  const route = React.useMemo<IShellRoute>(
    () =>
      parsed ?? {
        workspaceId,
        view: "inbox",
        threadId: null,
        studioOpen: false,
        studioArtifactId: null,
      },
    [parsed, workspaceId],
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

function WorkspaceShell({
  controller,
  state,
  workspaceId,
}: {
  controller: ShellController;
  state: ShellState;
  workspaceId: string;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  useRouteSync(controller, state, workspaceId);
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
      <ShellLayout
        state={state}
        api={api}
        transport={controller.transport}
        onInvite={controller.onInvite}
        onSignOut={controller.onSignOut}
        onCreateThread={controller.onCreateThread}
        onCreateWorkspace={controller.onCreateWorkspace}
        onCreateSandbox={controller.onCreateSandbox}
        onLinkSandbox={controller.onLinkSandbox}
      />
    </ShellViewContext.Provider>
  );
}

function WorkspaceGate({
  controller,
  state,
}: {
  controller: ShellController;
  state: ShellState;
}) {
  const { workspaceId = "" } = useParams();
  return (
    <WorkspaceShell
      controller={controller}
      state={state}
      workspaceId={workspaceId}
    />
  );
}

export function ShellGate() {
  const controller = useShellControllerContext();
  const state = useShellStateValue();
  if (state.signedOut) {
    return <AuthScreen transport={controller.transport} />;
  }
  return <WorkspaceGate controller={controller} state={state} />;
}

function RootRedirect({ state }: { state: ShellState }) {
  const location = useLocation();
  const workspaceId = state.home?.workspace.id ?? "";
  if (!workspaceId) return <ShellLoading />;
  return (
    <Navigate to={legacyDeepLinkPath(location.search, workspaceId)} replace />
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
  const { state, api } = useShellView();
  return <InboxView state={state} api={api} />;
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

export function DriveRoute() {
  const { state, api, transport } = useShellView();
  return <DriveView state={state} api={api} transport={transport} />;
}

export function LibraryRoute() {
  const { state, api, transport, onCreateSandbox } = useShellView();
  return (
    <LibraryView
      state={state}
      api={api}
      transport={transport}
      onCreateSandbox={onCreateSandbox}
    />
  );
}

export function WorkspaceSettingsRoute() {
  const { state, api, transport } = useShellView();
  return (
    <WorkspaceSettingsView
      key={state.home?.workspace.id ?? "none"}
      state={state}
      api={api}
      transport={transport}
    />
  );
}

export function WorkspaceFallback() {
  const { workspaceId = "" } = useParams();
  return <Navigate to={workspaceInboxPath(workspaceId)} replace />;
}
