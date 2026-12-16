import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IWorkspaceHome,
  IWorkspaceSchedule,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";
import { shell } from "../shell";
import type { IShellTransport } from "../transport/types";
import {
  categoryCount,
  LIBRARY_CATEGORIES,
  LibraryCategoryGrid,
  LibraryCategoryHeader,
  type LibraryCategoryKey,
} from "./LibraryCategories";
import { LibraryResourceCategoryView } from "./LibraryResourceCategoryView";
import { McpAccessSection } from "./McpAccessSection";
import { NewSandboxDialog } from "./NewSandboxDialog";
import { SchedulesCategoryView } from "./SchedulesCategoryView";
import { TeammatesCategoryView } from "./TeammatesCategoryView";
import { WorkspaceCard, NewWorkspaceCard } from "./WorkspaceCard";
import { WorkspaceDetail } from "./WorkspaceDetail";
import {
  DeleteWorkspaceDialog,
  RenameWorkspaceDialog,
} from "./WorkspaceDialogs";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

const useWorkspaceTeam = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const [team, setTeam] = React.useState<IWorkspaceTeam | null>(null);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    if (!workspaceId) return;
    let alive = true;
    transport
      .getWorkspaceTeam?.(workspaceId)
      .then(next => {
        if (!alive) return;
        setTeam(next);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setTeam({ members: [], invites: [] });
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [transport, workspaceId]);
  return { team, loading };
};

const useWorkspaceSchedules = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const [schedules, setSchedules] = React.useState<IWorkspaceSchedule[] | null>(
    null,
  );
  const refresh = React.useCallback(() => {
    if (!workspaceId) return;
    transport
      .listWorkspaceSchedules?.(workspaceId)
      .then(next => setSchedules(next.schedules))
      .catch(() => setSchedules([]));
  }, [transport, workspaceId]);
  React.useEffect(() => {
    refresh();
  }, [refresh]);
  return { schedules, loading: schedules === null, refresh };
};

function LibraryLoading() {
  return (
    <div className="shell-library-view">
      <p className="shell-library-empty">Loading library…</p>
    </div>
  );
}

function LibraryHeader() {
  return (
    <header className="shell-page-header">
      <div>
        <p className="shell-eyebrow">Principal only</p>
        <h1>Library</h1>
        <span>All the resources your team and agents can use.</span>
      </div>
    </header>
  );
}

function LibraryLanding({
  home,
  team,
  schedules,
  transport,
  onOpen,
}: {
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
  schedules: IWorkspaceSchedule[] | null;
  transport: IShellTransport;
  onOpen: (key: LibraryCategoryKey) => void;
}) {
  return (
    <>
      <LibraryCategoryGrid
        context={{ home, team, schedules }}
        onOpen={onOpen}
      />
      <McpAccessSection transport={transport} />
      <p className="shell-library-note">
        Members never get Library access; workspaces and resources become
        visible to them only when shared into a thread.
      </p>
    </>
  );
}

function WorkspacesGrid({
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
  const [category, setCategory] = React.useState<LibraryCategoryKey | null>(
    null,
  );
  const [newOpen, setNewOpen] = React.useState(false);
  const [renameId, setRenameId] = React.useState<string | null>(null);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  return {
    selectedId,
    setSelectedId,
    category,
    setCategory,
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

function CategoryContent({
  category,
  home,
  team,
  teamLoading,
  schedules,
  schedulesLoading,
  onCancelSchedule,
  actions,
}: {
  category: LibraryCategoryKey;
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
  teamLoading: boolean;
  schedules: IWorkspaceSchedule[] | null;
  schedulesLoading: boolean;
  onCancelSchedule: (schedule: IWorkspaceSchedule) => Promise<void>;
  actions: {
    onOpen: (id: string) => void;
    onDesktop: (id: string) => void;
    onRename: (id: string) => void;
    onDelete: (id: string) => void;
    onNew: () => void;
    onBack: () => void;
  };
}) {
  if (category === "workspaces") {
    return <WorkspacesGrid home={home} actions={actions} />;
  }
  if (category === "teammates") {
    return <TeammatesCategoryView team={team} loading={teamLoading} />;
  }
  if (category === "schedules") {
    return (
      <SchedulesCategoryView
        schedules={schedules}
        loading={schedulesLoading}
        onCancel={onCancelSchedule}
      />
    );
  }
  const descriptor = LIBRARY_CATEGORIES.find(item => item.key === category);
  if (!descriptor) return null;
  return <LibraryResourceCategoryView category={descriptor} home={home} />;
}

function LibraryCategoryPage({
  category,
  home,
  team,
  teamLoading,
  schedules,
  schedulesLoading,
  onCancelSchedule,
  actions,
}: {
  category: LibraryCategoryKey;
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
  teamLoading: boolean;
  schedules: IWorkspaceSchedule[] | null;
  schedulesLoading: boolean;
  onCancelSchedule: (schedule: IWorkspaceSchedule) => Promise<void>;
  actions: React.ComponentProps<typeof CategoryContent>["actions"];
}) {
  const descriptor =
    LIBRARY_CATEGORIES.find(item => item.key === category) ??
    LIBRARY_CATEGORIES[0]!;
  const context = { home, team, schedules };
  return (
    <>
      <LibraryCategoryHeader
        title={descriptor.label}
        count={categoryCount(descriptor, context)}
        onBack={() => actions.onBack()}
      />
      <CategoryContent
        category={category}
        home={home}
        team={team}
        teamLoading={teamLoading}
        schedules={schedules}
        schedulesLoading={schedulesLoading}
        onCancelSchedule={onCancelSchedule}
        actions={actions}
      />
    </>
  );
}

function LibraryLandingPage({
  home,
  team,
  schedules,
  transport,
  onOpen,
}: {
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
  schedules: IWorkspaceSchedule[] | null;
  transport: IShellTransport;
  onOpen: (key: LibraryCategoryKey) => void;
}) {
  return (
    <>
      <LibraryHeader />
      <LibraryLanding
        home={home}
        team={team}
        schedules={schedules}
        transport={transport}
        onOpen={onOpen}
      />
    </>
  );
}

const useLibraryFeed = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const { team, loading: teamLoading } = useWorkspaceTeam(
    transport,
    workspaceId,
  );
  const {
    schedules,
    loading: schedulesLoading,
    refresh: refreshSchedules,
  } = useWorkspaceSchedules(transport, workspaceId);
  const cancelSchedule = React.useCallback(
    async (schedule: IWorkspaceSchedule) => {
      if (!workspaceId || !transport.cancelWorkspaceSchedule) {
        throw new Error("Cancelling schedules is unavailable");
      }
      await transport.cancelWorkspaceSchedule(
        workspaceId,
        schedule.id,
        schedule.threadId,
      );
      refreshSchedules();
    },
    [refreshSchedules, transport, workspaceId],
  );
  return {
    team,
    teamLoading,
    schedules,
    schedulesLoading,
    refreshSchedules,
    cancelSchedule,
  };
};

function LibrarySelectedWorkspace({
  home,
  selectedId,
  transport,
  selection,
}: {
  home: IWorkspaceHome;
  selectedId: string;
  transport: IShellTransport;
  selection: ReturnType<typeof useLibrarySelection>;
}) {
  const selected = home.sandboxes.find(s => s.id === selectedId);
  if (!selected) return null;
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

const categoryActionsFor = (
  selection: ReturnType<typeof useLibrarySelection>,
) => ({
  onOpen: selection.setSelectedId,
  onDesktop: selection.setSelectedId,
  onRename: selection.setRenameId,
  onDelete: selection.setDeleteId,
  onNew: () => selection.setNewOpen(true),
  onBack: () => selection.setCategory(null),
});

function LibraryContent({
  home,
  team,
  teamLoading,
  schedules,
  schedulesLoading,
  onCancelSchedule,
  onOpenCategory,
  transport,
  selection,
}: {
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
  teamLoading: boolean;
  schedules: IWorkspaceSchedule[] | null;
  schedulesLoading: boolean;
  onCancelSchedule: (schedule: IWorkspaceSchedule) => Promise<void>;
  onOpenCategory: (key: LibraryCategoryKey) => void;
  transport: IShellTransport;
  selection: ReturnType<typeof useLibrarySelection>;
}) {
  if (!selection.category) {
    return (
      <LibraryLandingPage
        home={home}
        team={team}
        schedules={schedules}
        transport={transport}
        onOpen={onOpenCategory}
      />
    );
  }
  return (
    <LibraryCategoryPage
      category={selection.category}
      home={home}
      team={team}
      teamLoading={teamLoading}
      schedules={schedules}
      schedulesLoading={schedulesLoading}
      onCancelSchedule={onCancelSchedule}
      actions={categoryActionsFor(selection)}
    />
  );
}

function LibraryBody({
  home,
  team,
  teamLoading,
  schedules,
  schedulesLoading,
  onCancelSchedule,
  onOpenCategory,
  transport,
  selection,
}: {
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
  teamLoading: boolean;
  schedules: IWorkspaceSchedule[] | null;
  schedulesLoading: boolean;
  onCancelSchedule: (schedule: IWorkspaceSchedule) => Promise<void>;
  onOpenCategory: (key: LibraryCategoryKey) => void;
  transport: IShellTransport;
  selection: ReturnType<typeof useLibrarySelection>;
}) {
  if (
    selection.selectedId &&
    home.sandboxes.some(s => s.id === selection.selectedId)
  ) {
    return (
      <LibrarySelectedWorkspace
        home={home}
        selectedId={selection.selectedId}
        transport={transport}
        selection={selection}
      />
    );
  }
  return (
    <LibraryContent
      home={home}
      team={team}
      teamLoading={teamLoading}
      schedules={schedules}
      schedulesLoading={schedulesLoading}
      onCancelSchedule={onCancelSchedule}
      onOpenCategory={onOpenCategory}
      transport={transport}
      selection={selection}
    />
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
  const feed = useLibraryFeed(transport, home?.workspace.id);
  const openCategory = (key: LibraryCategoryKey) => {
    selection.setCategory(key);
    if (key === "schedules") feed.refreshSchedules();
  };
  if (!home) return <LibraryLoading />;
  return (
    <div className="shell-library-view">
      <LibraryBody
        home={home}
        team={feed.team}
        teamLoading={feed.teamLoading}
        schedules={feed.schedules}
        schedulesLoading={feed.schedulesLoading}
        onCancelSchedule={feed.cancelSchedule}
        onOpenCategory={openCategory}
        transport={transport}
        selection={selection}
      />
      <LibraryDialogs
        selection={selection}
        home={home}
        actions={actions}
        onCreateSandbox={onCreateSandbox}
      />
    </div>
  );
}
