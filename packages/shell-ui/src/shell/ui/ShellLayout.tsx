import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IInviteSubmitResult } from "./use-shell-actions";
import { Button } from "@/components/ui/button";
import { Outlet } from "react-router-dom";
import { shell } from "../shell";
import type { IShellTransport } from "../transport/types";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { ShellContext, ShellMain } from "../parts";
import { ContextPanel } from "./context/ContextPanel";
import { InviteDialog } from "./InviteDialog";
import {
  NewThreadDialog,
  type ICreateThreadFormInput,
} from "./NewThreadDialog";
import { NewAccountDialog } from "./NewAccountDialog";
import { StudioPanel } from "./studio/StudioPanel";
import { UiAgentBridge } from "./UiAgentBridge";
import { ShellAgentSurface } from "./ShellAgentSurface";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Sidebar } from "./sidebar/Sidebar";
import { CommandPalette } from "./command-palette/CommandPalette";
import { PanelResizer } from "./panel-resizer";
import {
  CONTEXT_MAX_WIDTH,
  CONTEXT_MIN_WIDTH,
  clampContextWidth,
} from "../engine/context";
import {
  STUDIO_MAX_WIDTH,
  STUDIO_MIN_WIDTH,
  clampStudioWidth,
} from "../engine/studio";
import { Topbar } from "./Topbar";
import { InviteThreadPicker } from "./setup/InviteThreadPicker";
import { WorkspaceSetupProvider } from "./setup/WorkspaceSetupProvider";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

// xterm.js and the dock load only after the user opens a workspace shell.
const TerminalDock = React.lazy(() =>
  import("./terminal/TerminalDock").then(module => ({
    default: module.TerminalDock,
  })),
);

export type IShellLayoutProps = {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onInvite: (threadId?: string) => Promise<IInviteSubmitResult>;
  onSignOut: () => Promise<void>;
  onCreateThread: (input: ICreateThreadFormInput) => Promise<string | null>;
  onCreateAccount: (name: string) => Promise<string | null>;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
  onLinkSandbox: (sandboxId: string) => Promise<string | null>;
};

function MainLoading() {
  return (
    <div className="shell-empty-state">
      <span className="shell-spinner" aria-hidden="true" />
      <p>
        <Shimmer>Loading account…</Shimmer>
      </p>
    </div>
  );
}

function MainColumn({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  return (
    <div className="shell-main-column">
      <Topbar state={state} api={api} />
      <ShellMain className="shell-main">
        {state.loading && !state.home ? <MainLoading /> : <Outlet />}
      </ShellMain>
      {state.terminalOpen && state.terminalSandboxId ? (
        <React.Suspense fallback={null}>
          <TerminalDock state={state} api={api} transport={transport} />
        </React.Suspense>
      ) : null}
    </div>
  );
}

const memberIdsOf = (thread: ShellState["snapshot"]): string[] =>
  thread ? thread.thread.collaborators.map(item => item.userId) : [];

const inviteThreadIdOf = (state: ShellState) => {
  if (state.inviteThreadId) return state.inviteThreadId;
  return state.snapshot?.thread.id ?? "";
};

const inviteThreadTitleOf = (state: ShellState, threadId: string) => {
  if (state.inviteThreadTitle) return state.inviteThreadTitle;
  const snapshotThread = state.snapshot?.thread;
  if (snapshotThread?.id === threadId) return snapshotThread.title;
  return null;
};

const inviteContext = (state: ShellState) => {
  const threadId = inviteThreadIdOf(state);
  const sameThread = state.snapshot?.thread.id === threadId;
  const threadTitle = inviteThreadTitleOf(state, threadId);
  return {
    threadId,
    threadTitle,
    workspaceId: state.home?.workspace.id ?? "",
    currentUserId: state.me?.user.id ?? "",
    existingMemberIds: sameThread ? memberIdsOf(state.snapshot) : [],
  };
};

function InviteOverlay({
  state,
  api,
  transport,
  onInvite,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onInvite: (threadId?: string) => Promise<IInviteSubmitResult>;
}) {
  const context = inviteContext(state);
  const refreshThread = () => {
    api.applyAccountEvent({ type: "team.changed" });
    if (
      !context.threadId ||
      state.snapshot?.thread.id !== context.threadId ||
      !transport.getThreadSnapshot
    ) {
      return;
    }
    void transport
      .getThreadSnapshot(context.threadId)
      .then(snapshot => api.setSnapshot(snapshot))
      .catch(() => undefined);
  };
  return (
    <InviteDialog
      key={`invite-${state.inviteOpen ? "open" : "closed"}`}
      open={state.inviteOpen}
      onClose={() => api.closeInvite()}
      onSubmit={() => onInvite(context.threadId || undefined)}
      transport={transport}
      workspaceId={context.workspaceId}
      threadId={context.threadId}
      threadTitle={context.threadTitle}
      existingMemberIds={context.existingMemberIds}
      currentUserId={context.currentUserId}
      onMemberAdded={refreshThread}
    />
  );
}
function ErrorToast({
  error,
  onDismiss,
}: {
  error: string;
  onDismiss: () => void;
}) {
  return (
    <div className="shell-error-toast" role="alert">
      <span>{error}</span>
      <Button aria-label="Dismiss error" onClick={onDismiss}>
        ×
      </Button>
    </div>
  );
}

function NewThreadOverlay({
  state,
  api,
  onCreateThread,
}: {
  state: ShellState;
  api: ShellApi;
  onCreateThread: (input: ICreateThreadFormInput) => Promise<string | null>;
}) {
  if (!state.home) return null;
  return (
    <NewThreadDialog
      key={`new-thread-${state.newThreadOpen ? "open" : "closed"}-${state.newThreadProjectId ?? ""}-${state.newThreadPurpose ?? ""}`}
      open={state.newThreadOpen}
      onClose={() => api.closeNewThread()}
      projects={state.home.projects}
      sandboxes={state.home.sandboxes}
      initialProjectId={state.newThreadProjectId}
      purpose={state.newThreadPurpose}
      onSubmit={onCreateThread}
    />
  );
}

function NewAccountOverlay({
  state,
  api,
  onCreateAccount,
}: {
  state: ShellState;
  api: ShellApi;
  onCreateAccount: (name: string) => Promise<string | null>;
}) {
  if (!state.me?.isPrincipal) return null;
  return (
    <NewAccountDialog
      key={`new-account-${state.newAccountOpen ? "open" : "closed"}`}
      open={state.newAccountOpen}
      onClose={() => api.closeNewAccount()}
      onSubmit={onCreateAccount}
    />
  );
}

function ShellOverlays({
  state,
  api,
  transport,
  onInvite,
  onSignOut,
  onCreateThread,
  onCreateAccount,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onInvite: (threadId?: string) => Promise<IInviteSubmitResult>;
  onSignOut: () => Promise<void>;
  onCreateThread: (input: ICreateThreadFormInput) => Promise<string | null>;
  onCreateAccount: (name: string) => Promise<string | null>;
}) {
  return (
    <>
      <InviteOverlay
        state={state}
        api={api}
        transport={transport}
        onInvite={onInvite}
      />
      <NewThreadOverlay
        state={state}
        api={api}
        onCreateThread={onCreateThread}
      />
      <NewAccountOverlay
        state={state}
        api={api}
        onCreateAccount={onCreateAccount}
      />
      {state.error ? (
        <ErrorToast error={state.error} onDismiss={() => api.setError(null)} />
      ) : null}
      <InviteThreadPicker />
      <CommandPalette
        state={state}
        api={api}
        transport={transport}
        onSignOut={onSignOut}
      />
    </>
  );
}
function LayoutContext({
  state,
  api,
  transport,
  onCreateSandbox,
  onLinkSandbox,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
  onLinkSandbox: (sandboxId: string) => Promise<string | null>;
}) {
  const isThreadView =
    state.activeNav === "thread" || state.activeNav === "cos";
  if (!isThreadView || !state.snapshot || !state.contextOpen) return null;
  return (
    <ShellContext
      id="shell-context-panel"
      className="shell-context"
      aria-label="Thread context"
      style={
        {
          "--shell-context-width": `${state.contextWidth}px`,
        } as React.CSSProperties
      }
    >
      <ContextPanel
        state={state}
        api={api}
        transport={transport}
        onCreateSandbox={onCreateSandbox}
        onLinkSandbox={onLinkSandbox}
      />
      <PanelResizer
        width={state.contextWidth}
        min={CONTEXT_MIN_WIDTH}
        max={CONTEXT_MAX_WIDTH}
        side="right"
        label="Resize thread context"
        className="shell-context-resizer"
        clamp={clampContextWidth}
        onResize={api.setContextWidth}
      />
    </ShellContext>
  );
}

function LayoutStudio({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  const show =
    (state.activeNav === "thread" || state.activeNav === "cos") &&
    Boolean(state.snapshot) &&
    state.studioOpen;
  if (!show) return null;
  return (
    <aside
      className="shell-studio"
      style={
        {
          "--shell-studio-width": `${state.studioWidth}px`,
        } as React.CSSProperties
      }
    >
      <PanelResizer
        width={state.studioWidth}
        min={STUDIO_MIN_WIDTH}
        max={STUDIO_MAX_WIDTH}
        side="right"
        label="Resize Studio"
        className="shell-studio-resizer"
        clamp={clampStudioWidth}
        onResize={api.setStudioWidth}
      />
      <StudioPanel state={state} api={api} transport={transport} />
    </aside>
  );
}

const sidebarStyle = (width: number) =>
  ({ "--sidebar-width": `${width}px` }) as React.CSSProperties;

function WorkspaceContent(props: IShellLayoutProps) {
  const { state, api } = props;
  return (
    <>
      <UiAgentBridge state={state} />
      <ShellAgentSurface state={state} api={api} />
      <MainColumn state={state} api={api} transport={props.transport} />
      <LayoutContext
        state={state}
        api={api}
        transport={props.transport}
        onCreateSandbox={props.onCreateSandbox}
        onLinkSandbox={props.onLinkSandbox}
      />
      <LayoutStudio state={state} api={api} transport={props.transport} />
    </>
  );
}

function ShellLayoutContent(props: IShellLayoutProps) {
  const { state, api, transport, onInvite } = props;
  return (
    <>
      <SidebarProvider
        className="shell-sidebar-provider"
        open={!state.sidebarCollapsed}
        onOpenChange={open => {
          if (open === state.sidebarCollapsed) api.toggleSidebarCollapsed();
        }}
        openMobile={state.sidebarOpen}
        onOpenMobileChange={open => {
          if (open !== state.sidebarOpen) api.toggleSidebar();
        }}
        style={sidebarStyle(state.sidebarWidth)}
      >
        <Sidebar
          state={state}
          api={api}
          transport={transport}
          onSignOut={props.onSignOut}
        />
        <SidebarInset className="shell-inset">
          <WorkspaceContent {...props} />
        </SidebarInset>
      </SidebarProvider>
      <ShellOverlays
        state={state}
        api={api}
        transport={props.transport}
        onInvite={onInvite}
        onSignOut={props.onSignOut}
        onCreateThread={props.onCreateThread}
        onCreateAccount={props.onCreateAccount}
      />
    </>
  );
}

export function ShellLayout(props: IShellLayoutProps) {
  return (
    <WorkspaceSetupProvider
      state={props.state}
      api={props.api}
      transport={props.transport}
    >
      <ShellLayoutContent {...props} />
    </WorkspaceSetupProvider>
  );
}
