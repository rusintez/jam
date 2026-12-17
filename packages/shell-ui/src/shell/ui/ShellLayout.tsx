import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IInviteSubmitResult } from "./use-shell-actions";
import { Button } from "@ui-sdk/react/button";
import { shell } from "../shell";
import type { IShellTransport } from "../transport/types";
import { ShellContext, ShellMain, ShellSidebar } from "../parts";
import { ContextPanel } from "./context/ContextPanel";
import { InboxView } from "./InboxView";
import { InviteDialog } from "./InviteDialog";
import {
  NewThreadDialog,
  type ICreateThreadFormInput,
} from "./NewThreadDialog";
import { DriveView } from "./DriveView";
import { LibraryView } from "./LibraryView";
import { StudioPanel } from "./studio/StudioPanel";
import { Sidebar } from "./sidebar/Sidebar";
import { PanelResizer } from "./panel-resizer";
import {
  CONTEXT_MAX_WIDTH,
  CONTEXT_MIN_WIDTH,
  clampContextWidth,
} from "../engine/context";
import {
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  clampSidebarWidth,
} from "../engine/sidebar";
import { ThreadView } from "./thread/ThreadView";
import { Topbar } from "./Topbar";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

export type IShellLayoutProps = {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onSend: () => void;
  onCancelRun?: (threadId: string, runId: string) => void;
  onInvite: (email: string) => Promise<IInviteSubmitResult>;
  onSignOut: () => Promise<void>;
  onCreateThread: (input: ICreateThreadFormInput) => Promise<string | null>;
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
      <p>Loading workspace…</p>
    </div>
  );
}

function MainContent({
  state,
  api,
  transport,
  onSend,
  onCancelRun,
  onCreateSandbox,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onSend: () => void;
  onCancelRun?: (threadId: string, runId: string) => void;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
}) {
  if (state.loading && !state.home) return <MainLoading />;
  if (state.activeNav === "inbox") return <InboxView state={state} api={api} />;
  if (state.activeNav === "drive") {
    return <DriveView state={state} api={api} transport={transport} />;
  }
  if (state.activeNav === "library") {
    return (
      <LibraryView
        state={state}
        api={api}
        transport={transport}
        onCreateSandbox={onCreateSandbox}
      />
    );
  }
  if (state.activeNav === "thread" || state.activeNav === "cos") {
    return (
      <ThreadView
        state={state}
        api={api}
        transport={transport}
        onSend={onSend}
        onCancelRun={onCancelRun}
      />
    );
  }
  return null;
}

function MainColumn({
  state,
  api,
  transport,
  onSend,
  onCancelRun,
  onCreateSandbox,
}: Pick<
  IShellLayoutProps,
  "state" | "api" | "transport" | "onSend" | "onCancelRun" | "onCreateSandbox"
>) {
  return (
    <div className="shell-main-column">
      <Topbar state={state} api={api} />
      <ShellMain className="shell-main">
        <MainContent
          state={state}
          api={api}
          transport={transport}
          onSend={onSend}
          onCancelRun={onCancelRun}
          onCreateSandbox={onCreateSandbox}
        />
      </ShellMain>
    </div>
  );
}

const memberIdsOf = (thread: ShellState["snapshot"]): string[] =>
  thread ? thread.thread.collaborators.map(item => item.userId) : [];

const inviteContext = (state: ShellState) => {
  const thread = state.snapshot?.thread;
  return {
    threadId: thread?.id ?? "",
    workspaceId: state.home?.workspace.id ?? "",
    currentUserId: state.me?.user.id ?? "",
    existingMemberIds: memberIdsOf(state.snapshot),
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
  onInvite: (email: string) => Promise<IInviteSubmitResult>;
}) {
  const context = inviteContext(state);
  const refreshThread = () => {
    if (!context.threadId || !transport.getThreadSnapshot) return;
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
      onSubmit={onInvite}
      transport={transport}
      workspaceId={context.workspaceId}
      threadId={context.threadId}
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
      key={`new-thread-${state.newThreadOpen ? "open" : "closed"}`}
      open={state.newThreadOpen}
      onClose={() => api.closeNewThread()}
      projects={state.home.projects}
      sandboxes={state.home.sandboxes}
      onSubmit={onCreateThread}
    />
  );
}

function ShellOverlays({
  state,
  api,
  transport,
  onInvite,
  onCreateThread,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onInvite: (email: string) => Promise<IInviteSubmitResult>;
  onCreateThread: (input: ICreateThreadFormInput) => Promise<string | null>;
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
      {state.error ? (
        <ErrorToast error={state.error} onDismiss={() => api.setError(null)} />
      ) : null}
    </>
  );
}
function LayoutSidebar({
  state,
  api,
  transport,
  onSignOut,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onSignOut: () => Promise<void>;
}) {
  return (
    <ShellSidebar
      className="shell-sidebar"
      style={
        {
          "--shell-sidebar-width": `${state.sidebarWidth}px`,
        } as React.CSSProperties
      }
    >
      <Sidebar
        state={state}
        api={api}
        transport={transport}
        onSignOut={onSignOut}
      />
      <PanelResizer
        width={state.sidebarWidth}
        min={SIDEBAR_MIN_WIDTH}
        max={SIDEBAR_MAX_WIDTH}
        side="left"
        label="Resize sidebar"
        className="shell-sidebar-resizer"
        clamp={clampSidebarWidth}
        onResize={api.setSidebarWidth}
      />
    </ShellSidebar>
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
  const showContext =
    (state.activeNav === "thread" || state.activeNav === "cos") &&
    Boolean(state.snapshot);
  if (!showContext) return null;
  return (
    <ShellContext
      className="shell-context"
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
    <aside className="shell-studio">
      <StudioPanel state={state} api={api} transport={transport} />
    </aside>
  );
}

export function ShellLayout(props: IShellLayoutProps) {
  const { state, api, onInvite } = props;
  return (
    <>
      <button
        type="button"
        className="shell-sidebar-backdrop"
        data-open={state.sidebarOpen ? "" : undefined}
        aria-label="Close sidebar"
        onClick={() => api.toggleSidebar()}
      />
      <LayoutSidebar
        state={state}
        api={api}
        transport={props.transport}
        onSignOut={props.onSignOut}
      />
      <MainColumn
        state={state}
        api={api}
        transport={props.transport}
        onSend={props.onSend}
        onCancelRun={props.onCancelRun}
        onCreateSandbox={props.onCreateSandbox}
      />
      <LayoutContext
        state={state}
        api={api}
        transport={props.transport}
        onCreateSandbox={props.onCreateSandbox}
        onLinkSandbox={props.onLinkSandbox}
      />
      <LayoutStudio state={state} api={api} transport={props.transport} />
      <ShellOverlays
        state={state}
        api={api}
        transport={props.transport}
        onInvite={onInvite}
        onCreateThread={props.onCreateThread}
      />
    </>
  );
}
