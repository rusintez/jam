import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import type { IResource, IWorkspaceHome } from "@uikit/shell-api/contracts";
import {
  FileTextIcon,
  GlobeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  MailIcon,
  PaletteIcon,
  PlugIcon,
  PlusIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react";
import { shell } from "../shell";
import type { IShellTransport } from "../transport/types";
import { McpAccessSection } from "./McpAccessSection";
import { NewSandboxDialog } from "./NewSandboxDialog";
import { WorkspaceCard, NewWorkspaceCard } from "./WorkspaceCard";
import { WorkspaceDetail } from "./WorkspaceDetail";
import {
  DeleteWorkspaceDialog,
  RenameWorkspaceDialog,
} from "./WorkspaceDialogs";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const RESOURCE_ICONS: Record<string, LucideIcon> = {
  jam_board: LayoutDashboardIcon,
  connector: PlugIcon,
  file: FileTextIcon,
  site: GlobeIcon,
  design: PaletteIcon,
  mailbox: MailIcon,
  vault: KeyRoundIcon,
  secret: KeyRoundIcon,
  skill: SparklesIcon,
  other: FileTextIcon,
};

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

function LibraryHeader({ onNew }: { onNew: () => void }) {
  return (
    <header className="shell-page-header">
      <div>
        <p className="shell-eyebrow">Principal only</p>
        <h1>Library</h1>
        <span>Manage workspaces and the resources agents can use.</span>
      </div>
      <div className="shell-library-actions">
        <Button data-variant="solid" onClick={onNew}>
          <PlusIcon size={14} aria-hidden="true" />
          New workspace
        </Button>
      </div>
    </header>
  );
}

function ResourceCard({ resource }: { resource: IResource }) {
  const Icon = RESOURCE_ICONS[resource.kind] ?? FileTextIcon;
  return (
    <article className="shell-library-card">
      <span className="shell-library-glyph" aria-hidden="true">
        <Icon size={16} />
      </span>
      <strong>{resource.name}</strong>
      <span>{resource.kind.replaceAll("_", " ")}</span>
    </article>
  );
}

function ResourcesSection({ resources }: { resources: readonly IResource[] }) {
  return (
    <section className="shell-library-section">
      <div className="shell-library-section-head">
        <h2>Resources</h2>
        <span>{resources.length}</span>
      </div>
      {resources.length === 0 ? (
        <p className="shell-library-empty">
          Connectors, boards, files, and other resources will appear here.
        </p>
      ) : (
        <div className="shell-library-grid">
          {resources.map(resource => (
            <ResourceCard key={resource.id} resource={resource} />
          ))}
        </div>
      )}
    </section>
  );
}

function WorkspacesSection({
  home,
  actions,
}: {
  home: IWorkspaceHome;
  actions: {
    onOpen: (id: string) => void;
    onDesktop: (id: string) => void;
    onRename: (id: string) => void;
    onDelete: (id: string) => void;
    onNew: () => void;
  };
}) {
  return (
    <section className="shell-library-section">
      <div className="shell-library-section-head">
        <h2>Workspaces</h2>
        <span>{home.sandboxes.length}</span>
      </div>
      <div className="shell-library-grid">
        {home.sandboxes.map(sandbox => (
          <WorkspaceCard
            key={sandbox.id}
            sandbox={sandbox}
            onOpen={() => actions.onOpen(sandbox.id)}
            onDesktop={() => actions.onDesktop(sandbox.id)}
            onRename={() => actions.onRename(sandbox.id)}
            onDelete={() => actions.onDelete(sandbox.id)}
          />
        ))}
        <NewWorkspaceCard onNew={actions.onNew} />
      </div>
    </section>
  );
}

function LibraryLanding({
  home,
  transport,
  actions,
}: {
  home: IWorkspaceHome;
  transport: IShellTransport;
  actions: React.ComponentProps<typeof WorkspacesSection>["actions"];
}) {
  return (
    <>
      <WorkspacesSection home={home} actions={actions} />
      <ResourcesSection resources={home.resources ?? []} />
      <McpAccessSection transport={transport} />
      <p className="shell-library-note">
        Members never get Library access; workspaces and resources become
        visible to them only when shared into a thread.
      </p>
    </>
  );
}

const useLibraryActions = (
  home: IWorkspaceHome | null,
  api: ShellApi,
  transport: IShellTransport,
) => {
  const reload = async (workspaceId: string) => {
    api.setHome(await transport.listWorkspace(workspaceId));
  };
  const rename = async (sandboxId: string, name: string) => {
    if (!home || !transport.renameSandbox) return "Renaming is unavailable";
    try {
      await transport.renameSandbox(home.workspace.id, sandboxId, name);
      await reload(home.workspace.id);
      return null;
    } catch (error) {
      return errorText(error);
    }
  };
  const remove = async (sandboxId: string) => {
    if (!home || !transport.deleteSandbox) return "Deleting is unavailable";
    try {
      await transport.deleteSandbox(home.workspace.id, sandboxId);
      await reload(home.workspace.id);
      return null;
    } catch (error) {
      return errorText(error);
    }
  };
  return { rename, remove };
};

const useLibrarySelection = () => {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [newOpen, setNewOpen] = React.useState(false);
  const [renameId, setRenameId] = React.useState<string | null>(null);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  return {
    selectedId,
    setSelectedId,
    newOpen,
    setNewOpen,
    renameId,
    setRenameId,
    deleteId,
    setDeleteId,
  };
};

function LibraryDialogs({
  selection,
  home,
  actions,
  onCreateSandbox,
}: {
  selection: ReturnType<typeof useLibrarySelection>;
  home: IWorkspaceHome;
  actions: ReturnType<typeof useLibraryActions>;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
}) {
  const renameTarget = home.sandboxes.find(s => s.id === selection.renameId);
  const deleteTarget = home.sandboxes.find(s => s.id === selection.deleteId);
  return (
    <>
      <NewSandboxDialog
        key={selection.newOpen ? "open" : "closed"}
        open={selection.newOpen}
        onClose={() => selection.setNewOpen(false)}
        onSubmit={name => onCreateSandbox(name, false)}
      />
      {renameTarget ? (
        <RenameWorkspaceDialog
          key={renameTarget.id}
          initialName={renameTarget.name}
          onClose={() => selection.setRenameId(null)}
          onSubmit={name => actions.rename(renameTarget.id, name)}
        />
      ) : null}
      {deleteTarget ? (
        <DeleteWorkspaceDialog
          key={deleteTarget.id}
          name={deleteTarget.name}
          onClose={() => selection.setDeleteId(null)}
          onConfirm={async () => {
            const result = await actions.remove(deleteTarget.id);
            if (!result) selection.setSelectedId(null);
            return result;
          }}
        />
      ) : null}
    </>
  );
}

function LibraryBody({
  home,
  transport,
  selection,
}: {
  home: IWorkspaceHome;
  transport: IShellTransport;
  selection: ReturnType<typeof useLibrarySelection>;
}) {
  const selected = home.sandboxes.find(s => s.id === selection.selectedId);
  if (selected) {
    return (
      <WorkspaceDetail
        workspaceId={home.workspace.id}
        sandbox={selected}
        transport={transport}
        onBack={() => selection.setSelectedId(null)}
        onRename={() => selection.setRenameId(selected.id)}
        onDelete={() => selection.setDeleteId(selected.id)}
      />
    );
  }
  return (
    <>
      <LibraryHeader onNew={() => selection.setNewOpen(true)} />
      <LibraryLanding
        home={home}
        transport={transport}
        actions={{
          onOpen: selection.setSelectedId,
          onDesktop: selection.setSelectedId,
          onRename: selection.setRenameId,
          onDelete: selection.setDeleteId,
          onNew: () => selection.setNewOpen(true),
        }}
      />
    </>
  );
}

export function LibraryView({
  state,
  api,
  transport,
  onCreateSandbox,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
}) {
  const home = state.home;
  const selection = useLibrarySelection();
  const actions = useLibraryActions(home, api, transport);
  if (!home) {
    return (
      <div className="shell-library-view">
        <p className="shell-library-empty">Loading library…</p>
      </div>
    );
  }
  return (
    <div className="shell-library-view">
      <LibraryBody home={home} transport={transport} selection={selection} />
      <LibraryDialogs
        selection={selection}
        home={home}
        actions={actions}
        onCreateSandbox={onCreateSandbox}
      />
    </div>
  );
}
