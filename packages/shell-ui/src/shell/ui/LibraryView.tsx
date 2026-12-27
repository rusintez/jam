import * as React from "react";
import { useLocation } from "react-router-dom";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IProjectStyleGuide,
  ISite,
  ISkill,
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
  LIBRARY_CATEGORY_FOR_RESOURCE_KIND,
  type LibraryCategoryKey,
} from "./LibraryCategories";
import { LibraryResourceCategoryView } from "./LibraryResourceCategoryView";
import { BoardsCategoryView } from "./BoardsCategoryView";
import { McpAccessSection } from "./McpAccessSection";
import { NewSandboxDialog } from "./NewSandboxDialog";
import { SchedulesCategoryView } from "./SchedulesCategoryView";
import { SitesCategoryView } from "./SitesCategoryView";
import { SkillsCategoryView } from "./SkillsCategoryView";
import { StyleGuidesCategoryView } from "./StyleGuidesCategoryView";
import { TeammatesCategoryView } from "./TeammatesCategoryView";
import { ActivityCategoryView } from "./audit/ActivityCategoryView";
import { ConnectorsCategoryView } from "./ConnectorsCategoryView";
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

const useAccountTeam = (
  transport: IShellTransport,
  workspaceId: string | undefined,
  revision = 0,
) => {
  const [team, setTeam] = React.useState<IWorkspaceTeam | null>(null);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    const requestRevision = revision;
    if (!workspaceId || requestRevision < 0) return;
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
  }, [revision, transport, workspaceId]);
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

const useWorkspaceSkills = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const [skills, setSkills] = React.useState<ISkill[] | null>(null);
  const refresh = React.useCallback(() => {
    if (!workspaceId) return;
    transport
      .listWorkspaceSkills?.(workspaceId)
      .then(next => setSkills(next.skills))
      .catch(() => setSkills([]));
  }, [transport, workspaceId]);
  React.useEffect(() => {
    refresh();
  }, [refresh]);
  return { skills, loading: skills === null, refresh };
};

const useWorkspaceStyleGuides = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const [styleGuides, setStyleGuides] = React.useState<
    IProjectStyleGuide[] | null
  >(null);
  const refresh = React.useCallback(() => {
    if (!workspaceId) return;
    const list = transport.listProjectStyleGuides;
    const request = list
      ? list(workspaceId).then(next => next.styleGuides)
      : Promise.resolve([]);
    void request.then(setStyleGuides).catch(() => setStyleGuides([]));
  }, [transport, workspaceId]);
  React.useEffect(() => {
    refresh();
  }, [refresh]);
  return { styleGuides, loading: styleGuides === null, refresh };
};

const useWorkspaceSites = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const [sites, setSites] = React.useState<ISite[] | null>(null);
  const refresh = React.useCallback(() => {
    if (!workspaceId) return;
    transport
      .listWorkspaceSites?.(workspaceId)
      .then(next => setSites(next.sites))
      .catch(() => setSites([]));
  }, [transport, workspaceId]);
  React.useEffect(() => {
    refresh();
  }, [refresh]);
  return { sites, loading: sites === null, refresh };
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
  styleGuides,
  skills,
  sites,
  transport,
  onOpen,
}: {
  home: IWorkspaceHome;
  team: IWorkspaceTeam | null;
  schedules: IWorkspaceSchedule[] | null;
  styleGuides: IProjectStyleGuide[] | null;
  skills: ISkill[] | null;
  sites: ISite[] | null;
  transport: IShellTransport;
  onOpen: (key: LibraryCategoryKey) => void;
}) {
  return (
    <>
      <LibraryCategoryGrid
        context={{ home, team, schedules, styleGuides, skills, sites }}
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

const useLibrarySelection = (search: string) => {
  const params = React.useMemo(() => new URLSearchParams(search), [search]);
  const resourceId = params.get("resource");
  const [selectedId, setSelectedId] = React.useState<string | null>(() =>
    params.get("workspace"),
  );
  const [category, setCategory] = React.useState<LibraryCategoryKey | null>(
    () => {
      const requested = params.get("category");
      return LIBRARY_CATEGORIES.some(item => item.key === requested)
        ? (requested as LibraryCategoryKey)
        : null;
    },
  );
  const [newOpen, setNewOpen] = React.useState(() => params.get("new") === "1");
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
    resourceId,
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

type ILibraryData = {
  home: IWorkspaceHome;
  api: ShellApi;
  state: ShellState;
  team: IWorkspaceTeam | null;
  teamLoading: boolean;
  schedules: IWorkspaceSchedule[] | null;
  schedulesLoading: boolean;
  styleGuides: IProjectStyleGuide[] | null;
  styleGuidesLoading: boolean;
  skills: ISkill[] | null;
  skillsLoading: boolean;
  sites: ISite[] | null;
  sitesLoading: boolean;
  onRefreshSites: () => void;
  onRefreshStyleGuides: () => void;
  onCancelSchedule: (schedule: IWorkspaceSchedule) => Promise<void>;
  onRefreshSkills: () => void;
  onOpenCategory: (key: LibraryCategoryKey) => void;
  onOpenThread: (threadId: string) => void;
  transport: IShellTransport;
  selection: ReturnType<typeof useLibrarySelection>;
};

type ICategoryActions = {
  onOpen: (id: string) => void;
  onDesktop: (id: string) => void;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
  onBack: () => void;
};

function ActivityContent({ data }: { data: ILibraryData }) {
  return (
    <ActivityCategoryView
      transport={data.transport}
      workspaceId={data.home.workspace.id}
      team={data.team}
      onOpenThread={data.onOpenThread}
    />
  );
}

function StyleGuidesContent({ data }: { data: ILibraryData }) {
  return (
    <StyleGuidesCategoryView
      home={data.home}
      guides={data.styleGuides}
      loading={data.styleGuidesLoading}
      transport={data.transport}
      canEdit={data.home.role === "principal"}
      onRefresh={data.onRefreshStyleGuides}
    />
  );
}

function SkillsContent({ data }: { data: ILibraryData }) {
  return (
    <SkillsCategoryView
      transport={data.transport}
      workspaceId={data.home.workspace.id}
      skills={data.skills}
      loading={data.skillsLoading}
      onRefresh={data.onRefreshSkills}
    />
  );
}

type ISimpleRenderer = (
  data: ILibraryData,
  actions: ICategoryActions,
) => React.ReactNode;

const SIMPLE_RENDERERS: Partial<Record<LibraryCategoryKey, ISimpleRenderer>> = {
  workspaces: (data, actions) => (
    <WorkspacesGrid home={data.home} actions={actions} />
  ),
  teammates: data => (
    <TeammatesCategoryView team={data.team} loading={data.teamLoading} />
  ),
  activity: data => <ActivityContent data={data} />,
  schedules: data => (
    <SchedulesCategoryView
      schedules={data.schedules}
      loading={data.schedulesLoading}
      onCancel={data.onCancelSchedule}
    />
  ),
  styleGuides: data => <StyleGuidesContent data={data} />,
  skills: data => <SkillsContent data={data} />,
};

function CategoryContent({
  category,
  data,
  actions,
}: {
  category: LibraryCategoryKey;
  data: ILibraryData;
  actions: ICategoryActions;
}) {
  const renderSimple = SIMPLE_RENDERERS[category];
  if (renderSimple) return renderSimple(data, actions);
  if (category === "connectors") {
    return (
      <ConnectorsCategoryView
        home={data.home}
        transport={data.transport}
        onEvent={event => data.api.applyAccountEvent(event)}
      />
    );
  }
  if (category === "styleGuides") return <StyleGuidesContent data={data} />;
  return <SecondaryCategoryContent data={data} />;
}

function SecondaryCategoryContent({ data }: { data: ILibraryData }) {
  const { category } = data.selection;
  if (category === "skills") return <SkillsContent data={data} />;
  if (category === "boards") {
    return (
      <BoardsCategoryView
        state={data.state}
        workspaceId={data.home.workspace.id}
        transport={data.transport}
      />
    );
  }
  if (category === "sites") {
    return (
      <SitesCategoryView
        transport={data.transport}
        sites={data.sites}
        loading={data.sitesLoading}
        onRefresh={data.onRefreshSites}
      />
    );
  }
  return category ? (
    <ResourceCategoryFallback category={category} data={data} />
  ) : null;
}

function ResourceCategoryFallback({
  category,
  data,
}: {
  category: LibraryCategoryKey;
  data: ILibraryData;
}) {
  const descriptor = LIBRARY_CATEGORIES.find(item => item.key === category);
  if (!descriptor) return null;
  return (
    <LibraryResourceCategoryView
      category={descriptor}
      home={data.home}
      transport={data.transport}
      initialSelectedId={data.selection.resourceId}
      onEvent={event => data.api.applyAccountEvent(event)}
    />
  );
}

function LibraryCategoryPage({
  category,
  data,
  actions,
}: {
  category: LibraryCategoryKey;
  data: ILibraryData;
  actions: ICategoryActions;
}) {
  const descriptor =
    LIBRARY_CATEGORIES.find(item => item.key === category) ??
    LIBRARY_CATEGORIES[0]!;
  const context = {
    home: data.home,
    team: data.team,
    schedules: data.schedules,
    styleGuides: data.styleGuides,
    skills: data.skills,
    sites: data.sites,
  };
  return (
    <>
      <LibraryCategoryHeader
        title={descriptor.label}
        count={categoryCount(descriptor, context) ?? undefined}
        onBack={() => actions.onBack()}
      />
      <CategoryContent category={category} data={data} actions={actions} />
    </>
  );
}

function LibraryLandingPage({ data }: { data: ILibraryData }) {
  return (
    <>
      <LibraryHeader />
      <LibraryLanding
        home={data.home}
        team={data.team}
        schedules={data.schedules}
        styleGuides={data.styleGuides}
        skills={data.skills}
        sites={data.sites}
        transport={data.transport}
        onOpen={data.onOpenCategory}
      />
    </>
  );
}

const useCancelWorkspaceSchedule = (
  transport: IShellTransport,
  workspaceId: string | undefined,
  refreshSchedules: () => void,
) =>
  React.useCallback(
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

const useLibraryFeed = (
  transport: IShellTransport,
  workspaceId: string | undefined,
  teamRevision: number,
) => {
  const { team, loading: teamLoading } = useAccountTeam(
    transport,
    workspaceId,
    teamRevision,
  );
  const {
    schedules,
    loading: schedulesLoading,
    refresh: refreshSchedules,
  } = useWorkspaceSchedules(transport, workspaceId);
  const {
    styleGuides,
    loading: styleGuidesLoading,
    refresh: refreshStyleGuides,
  } = useWorkspaceStyleGuides(transport, workspaceId);
  const {
    skills,
    loading: skillsLoading,
    refresh: refreshSkills,
  } = useWorkspaceSkills(transport, workspaceId);
  const cancelSchedule = useCancelWorkspaceSchedule(
    transport,
    workspaceId,
    refreshSchedules,
  );
  return {
    team,
    teamLoading,
    schedules,
    schedulesLoading,
    styleGuides,
    styleGuidesLoading,
    skills,
    skillsLoading,
    refreshSchedules,
    refreshStyleGuides,
    refreshSkills,
    cancelSchedule,
  };
};

function LibrarySelectedWorkspace({
  data,
  selectedId,
}: {
  data: ILibraryData;
  selectedId: string;
}) {
  const selected = data.home.sandboxes.find(s => s.id === selectedId);
  if (!selected) return null;
  return (
    <WorkspaceDetail
      workspaceId={data.home.workspace.id}
      sandbox={selected}
      transport={data.transport}
      onBack={() => data.selection.setSelectedId(null)}
      onRename={() => data.selection.setRenameId(selected.id)}
      onDelete={() => data.selection.setDeleteId(selected.id)}
    />
  );
}

const categoryActionsFor = (
  selection: ReturnType<typeof useLibrarySelection>,
): ICategoryActions => ({
  onOpen: selection.setSelectedId,
  onDesktop: selection.setSelectedId,
  onRename: selection.setRenameId,
  onDelete: selection.setDeleteId,
  onNew: () => selection.setNewOpen(true),
  onBack: () => selection.setCategory(null),
});

const categoryForResource = (
  home: IWorkspaceHome,
  resourceId: string | null,
): LibraryCategoryKey | null => {
  if (!resourceId) return null;
  const resource = (home.resources ?? []).find(item => item.id === resourceId);
  if (!resource) return null;
  return LIBRARY_CATEGORY_FOR_RESOURCE_KIND[resource.kind] ?? null;
};

function LibraryBody({
  data,
  actions,
}: {
  data: ILibraryData;
  actions: ICategoryActions;
}) {
  if (
    data.selection.selectedId &&
    data.home.sandboxes.some(s => s.id === data.selection.selectedId)
  ) {
    return (
      <LibrarySelectedWorkspace
        data={data}
        selectedId={data.selection.selectedId}
      />
    );
  }
  const category =
    data.selection.category ??
    categoryForResource(data.home, data.selection.resourceId);
  if (!category) return <LibraryLandingPage data={data} />;
  return (
    <LibraryCategoryPage category={category} data={data} actions={actions} />
  );
}

const buildLibraryData = (input: {
  home: IWorkspaceHome;
  api: ShellApi;
  state: ShellState;
  transport: IShellTransport;
  selection: ReturnType<typeof useLibrarySelection>;
  feed: ReturnType<typeof useLibraryFeed>;
  sitesFeed: ReturnType<typeof useWorkspaceSites>;
  refreshSkills: () => void;
  onOpenCategory: (key: LibraryCategoryKey) => void;
}): ILibraryData => ({
  home: input.home,
  api: input.api,
  state: input.state,
  team: input.feed.team,
  teamLoading: input.feed.teamLoading,
  schedules: input.feed.schedules,
  schedulesLoading: input.feed.schedulesLoading,
  styleGuides: input.feed.styleGuides,
  styleGuidesLoading: input.feed.styleGuidesLoading,
  skills: input.feed.skills,
  skillsLoading: input.feed.skillsLoading,
  sites: input.sitesFeed.sites,
  sitesLoading: input.sitesFeed.loading,
  onRefreshSites: input.sitesFeed.refresh,
  onRefreshStyleGuides: input.feed.refreshStyleGuides,
  onCancelSchedule: input.feed.cancelSchedule,
  onRefreshSkills: input.refreshSkills,
  onOpenCategory: input.onOpenCategory,
  onOpenThread: input.api.openThread,
  transport: input.transport,
  selection: input.selection,
});

function LibraryReady({
  home,
  api,
  state,
  transport,
  selection,
  feed,
}: {
  home: IWorkspaceHome;
  api: ShellApi;
  state: ShellState;
  transport: IShellTransport;
  selection: ReturnType<typeof useLibrarySelection>;
  feed: ReturnType<typeof useLibraryFeed>;
}) {
  const sitesFeed = useWorkspaceSites(transport, home.workspace.id);
  const refreshSkills = () => {
    feed.refreshSkills();
    void transport
      .listWorkspace(home.workspace.id)
      .then(next => api.setHome(next))
      .catch(() => undefined);
  };
  const openCategory = (key: LibraryCategoryKey) => {
    selection.setCategory(key);
    if (key === "schedules") feed.refreshSchedules();
    if (key === "styleGuides") feed.refreshStyleGuides();
    if (key === "skills") refreshSkills();
    if (key === "sites") sitesFeed.refresh();
  };
  const data = buildLibraryData({
    home,
    api,
    state,
    transport,
    selection,
    feed,
    sitesFeed,
    refreshSkills,
    onOpenCategory: openCategory,
  });
  return <LibraryBody data={data} actions={categoryActionsFor(selection)} />;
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
  const location = useLocation();
  const home = state.home;
  const selection = useLibrarySelection(location.search);
  const actions = useLibraryActions(home, api, transport);
  const feed = useLibraryFeed(
    transport,
    home?.workspace.id,
    state.teamRevision,
  );
  if (!home) return <LibraryLoading />;
  return (
    <div className="shell-library-view">
      <LibraryReady
        home={home}
        api={api}
        state={state}
        transport={transport}
        selection={selection}
        feed={feed}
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
