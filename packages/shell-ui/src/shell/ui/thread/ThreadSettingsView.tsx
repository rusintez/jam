import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import { ArrowLeftIcon } from "lucide-react";
import { shell } from "../../shell";
import { splitThreadResourceLinks } from "../../engine/context";
import { capabilitiesForThread } from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { ThreadContextDetails } from "../context/ContextPanel";
import { ThreadArchiveSection } from "./ThreadArchive";
import { ThreadRenameSection } from "./ThreadRename";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];
type Snapshot = NonNullable<ShellState["snapshot"]>;

function ThreadOverview({
  state,
  snapshot,
}: {
  state: ShellState;
  snapshot: Snapshot;
}) {
  const thread = snapshot.thread;
  const projectName = thread.projectId
    ? (state.home?.projects.find(project => project.id === thread.projectId)
        ?.name ?? "Project")
    : "Unfiled";
  const workspaces = splitThreadResourceLinks(
    snapshot.resourceLinks,
  ).workspaces;
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Overview</h2>
        <span>Where this thread lives and how it is configured.</span>
      </div>
      <div className="shell-settings-stats">
        <div className="shell-settings-stat">
          <span>Project</span>
          <strong>{projectName}</strong>
        </div>
        <div className="shell-settings-stat">
          <span>Mode</span>
          <strong>{thread.planMode ? "Plan" : "Build"}</strong>
        </div>
        <div className="shell-settings-stat">
          <span>Participants</span>
          <strong>{thread.collaborators.length}</strong>
        </div>
        <div className="shell-settings-stat">
          <span>Workspaces</span>
          <strong>{workspaces.length}</strong>
        </div>
        <div className="shell-settings-stat">
          <span>Access</span>
          <strong>{thread.readOnly ? "Read-only" : "Writable"}</strong>
        </div>
      </div>
    </section>
  );
}

function ThreadSettingsHeader({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  return (
    <header className="shell-page-header">
      <div>
        <p className="shell-eyebrow">Thread settings</p>
        <h1>{title}</h1>
        <span>
          Manage this thread&apos;s name, participants, workspaces, assets, and
          context.
        </span>
      </div>
      <Button variant="secondary" onClick={onBack}>
        <ArrowLeftIcon size={14} aria-hidden="true" />
        Back to thread
      </Button>
    </header>
  );
}

function ThreadSettingsTop({
  state,
  api,
  transport,
  snapshot,
  principal,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  snapshot: Snapshot;
  principal: boolean;
}) {
  const thread = snapshot.thread;
  return (
    <>
      <ThreadSettingsHeader
        title={thread.title}
        onBack={() => api.openThread(thread.id)}
      />
      <ThreadOverview state={state} snapshot={snapshot} />
      {principal && thread.kind === "thread" ? (
        <>
          <ThreadRenameSection
            key={thread.id}
            thread={thread}
            transport={transport}
            api={api}
          />
          <ThreadArchiveSection
            thread={thread}
            active={state.activeThreadId === thread.id}
            transport={transport}
            api={api}
          />
        </>
      ) : null}
    </>
  );
}

function ThreadSettingsLoaded({
  state,
  api,
  transport,
  snapshot,
  refreshThread,
  onCreateSandbox,
  onLinkSandbox,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  snapshot: Snapshot;
  refreshThread: () => Promise<void>;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
  onLinkSandbox: (sandboxId: string) => Promise<string | null>;
}) {
  const principal = capabilitiesForThread(
    state.me,
    state.home,
    snapshot.thread,
  ).principal;
  return (
    <div className="shell-settings-page shell-thread-settings">
      <div className="shell-settings-view">
        <ThreadSettingsTop
          state={state}
          api={api}
          transport={transport}
          snapshot={snapshot}
          principal={principal}
        />
        <div className="shell-thread-settings-context">
          <ThreadContextDetails
            state={state}
            api={api}
            transport={transport}
            principal={principal}
            refreshThread={refreshThread}
            onCreateSandbox={onCreateSandbox}
            onLinkSandbox={onLinkSandbox}
          />
        </div>
      </div>
    </div>
  );
}

export function ThreadSettingsView({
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
  const snapshot = state.snapshot;
  const threadId = snapshot?.thread.id ?? "";
  const refreshThread = React.useCallback(async () => {
    if (!threadId || !transport.getThreadSnapshot) return;
    api.setSnapshot(await transport.getThreadSnapshot(threadId));
  }, [api, threadId, transport]);
  if (!snapshot || !state.me) {
    return (
      <div className="shell-settings-page">
        <div className="shell-settings-view">
          <div className="shell-empty-state">
            <span className="shell-spinner" aria-hidden="true" />
            <p>Loading thread settings…</p>
          </div>
        </div>
      </div>
    );
  }
  return (
    <ThreadSettingsLoaded
      state={state}
      api={api}
      transport={transport}
      snapshot={snapshot}
      refreshThread={refreshThread}
      onCreateSandbox={onCreateSandbox}
      onLinkSandbox={onLinkSandbox}
    />
  );
}
