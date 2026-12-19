import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import type {
  ISandboxSummary,
  IThreadResourceLink,
} from "@uikit/shell-api/contracts";
import { TerminalIcon } from "lucide-react";
import { shell } from "../../shell";
import {
  availableWorkspaceSandboxes,
  splitThreadResourceLinks,
} from "../../engine/context";
import { sandboxRoleLabel, sandboxStatusLabel } from "../../engine/sandboxes";
import {
  canManageThreadResourcesUi,
  capabilitiesForAccount,
} from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { NewSandboxDialog } from "../NewSandboxDialog";
import { WorkspaceAddMenu, WorkspaceMenu } from "./ContextWorkspaceMenus";

type ShellState = StateOf<typeof shell, "root">;

type IWorkspaceActions = {
  dialogOpen: boolean;
  setDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
  busyId: string | null;
  error: string;
  remove: (workspace: IThreadResourceLink) => Promise<void>;
  link: (sandboxId: string) => Promise<void>;
};

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not update workspace";

function WorkspaceRow({
  workspace,
  canManage,
  busy,
  onRemove,
}: {
  workspace: IThreadResourceLink;
  canManage: boolean;
  busy: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="shell-context-row shell-context-workspace" data-busy={busy}>
      <span className="shell-context-row-icon" aria-hidden="true">
        <TerminalIcon size={15} />
      </span>
      <div className="shell-context-row-copy">
        <strong>{workspace.name}</strong>
        <span>
          {sandboxRoleLabel(workspace)} · {sandboxStatusLabel(workspace.status)}
        </span>
      </div>
      {canManage ? (
        <WorkspaceMenu workspace={workspace} busy={busy} onRemove={onRemove} />
      ) : null}
    </div>
  );
}

function WorkspaceList({
  workspaces,
  canManage,
  busyId,
  onRemove,
}: {
  workspaces: readonly IThreadResourceLink[];
  canManage: boolean;
  busyId: string | null;
  onRemove: (workspace: IThreadResourceLink) => void;
}) {
  if (workspaces.length === 0) {
    return (
      <div className="shell-context-empty">
        <p>No workspace linked.</p>
        <span>
          Link a workspace so Astra can run commands and save files for this
          thread.
        </span>
      </div>
    );
  }
  return (
    <div className="shell-context-list">
      {workspaces.map(workspace => (
        <WorkspaceRow
          key={workspace.resourceId}
          workspace={workspace}
          canManage={canManage}
          busy={busyId === workspace.resourceId}
          onRemove={() => onRemove(workspace)}
        />
      ))}
    </div>
  );
}

const useWorkspaceActions = (
  transport: IShellTransport,
  threadId: string,
  onRefresh: () => Promise<void>,
  onLink: (sandboxId: string) => Promise<string | null>,
) => {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const remove = async (workspace: IThreadResourceLink) => {
    if (busyId) return;
    if (!transport.unlinkThreadResource) {
      setError("Removing workspaces is unavailable");
      return;
    }
    setBusyId(workspace.resourceId);
    setError("");
    try {
      await transport.unlinkThreadResource(threadId, workspace.resourceId);
      await onRefresh();
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      setBusyId(null);
    }
  };
  const link = async (sandboxId: string) => {
    setError("");
    const nextError = await onLink(sandboxId);
    if (nextError) setError(nextError);
  };
  return { dialogOpen, setDialogOpen, busyId, error, remove, link };
};

function WorkspacesHead({
  count,
  available,
  canManage,
  busy,
  onLink,
  onNew,
}: {
  count: number;
  available: readonly ISandboxSummary[];
  canManage: boolean;
  busy: boolean;
  onLink: (sandboxId: string) => void;
  onNew: () => void;
}) {
  return (
    <div className="shell-context-section-head">
      <div className="shell-context-section-title">
        <h3>Workspaces</h3>
        <span>{count}</span>
      </div>
      {canManage ? (
        <WorkspaceAddMenu
          available={available}
          disabled={busy}
          onLink={onLink}
          onNew={onNew}
        />
      ) : null}
    </div>
  );
}

function WorkspacesBody({
  workspaces,
  available,
  canManage,
  actions,
  onCreate,
}: {
  workspaces: readonly IThreadResourceLink[];
  available: readonly ISandboxSummary[];
  canManage: boolean;
  actions: IWorkspaceActions;
  onCreate: (name: string, linkToThread: boolean) => Promise<string | null>;
}) {
  return (
    <section className="shell-context-section shell-context-workspaces">
      <WorkspacesHead
        count={workspaces.length}
        available={available}
        canManage={canManage}
        busy={actions.busyId !== null}
        onLink={sandboxId => void actions.link(sandboxId)}
        onNew={() => actions.setDialogOpen(true)}
      />
      {actions.error ? (
        <p className="shell-form-error" role="alert">
          {actions.error}
        </p>
      ) : null}
      <WorkspaceList
        workspaces={workspaces}
        canManage={canManage}
        busyId={actions.busyId}
        onRemove={workspace => void actions.remove(workspace)}
      />
      {canManage ? (
        <NewSandboxDialog
          key={actions.dialogOpen ? "open" : "closed"}
          open={actions.dialogOpen}
          onClose={() => actions.setDialogOpen(false)}
          onSubmit={name => onCreate(name, true)}
          description="Add a workspace and link it to this thread so Astra can use it."
        />
      ) : null}
    </section>
  );
}

export function ContextWorkspaces({
  state,
  transport,
  onRefresh,
  onCreate,
  onLink,
}: {
  state: ShellState;
  transport: IShellTransport;
  onRefresh: () => Promise<void>;
  onCreate: (name: string, linkToThread: boolean) => Promise<string | null>;
  onLink: (sandboxId: string) => Promise<string | null>;
}) {
  const snapshot = state.snapshot;
  const me = state.me;
  const threadId = snapshot?.thread.id ?? "";
  const actions = useWorkspaceActions(transport, threadId, onRefresh, onLink);
  if (!snapshot || !me) return null;
  const capabilities = capabilitiesForAccount(me, state.home);
  const canManage = canManageThreadResourcesUi(snapshot.thread, capabilities);
  const { workspaces } = splitThreadResourceLinks(snapshot.resourceLinks);
  const available = availableWorkspaceSandboxes(
    snapshot.resourceLinks,
    state.home?.sandboxes ?? [],
  );
  return (
    <WorkspacesBody
      workspaces={workspaces}
      available={available}
      canManage={canManage}
      actions={actions}
      onCreate={onCreate}
    />
  );
}
