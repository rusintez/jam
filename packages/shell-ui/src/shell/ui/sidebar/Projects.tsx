import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IProject } from "@uikit/shell-api/contracts";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { SidebarGroupLabel } from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArchiveIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  FolderPlusIcon,
  GripVerticalIcon,
  MessageSquarePlusIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
} from "lucide-react";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { capabilitiesForAccount } from "../../engine/permissions";
import {
  groupThreads,
  threadSidebarStatus,
  type IThreadGroup,
} from "../../engine/threads";
import { ThreadRow } from "./ThreadRow";
import {
  ArchiveProjectDialog,
  EditProjectDialog,
  NewProjectDialog,
  type IProjectDraft,
} from "./ProjectDialogs";
import { ProjectGlyph } from "../ProjectGlyph";
import { useIncrementalList } from "../useIncrementalList";
import { RenameThreadDialog } from "../thread/ThreadRename";
import { ThreadArchiveDialog } from "../thread/ThreadArchive";
import { sidebarRowKeys, useSidebarKeyboardContext } from "./SidebarKeyboard";
import {
  useProjectReorder,
  type IProjectReorderControls,
} from "./useProjectDrag";
import {
  focusProjectInSidebar,
  onFocusProject,
  onProjectDialog,
  onThreadDialog,
  openThreadDialog,
  type IShellProjectDialog,
  type IShellThreadDialog,
} from "../ui-events";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

type IProjectMoveProps = {
  project: IProject;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
};

function ProjectMoveItems({
  project,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
}: IProjectMoveProps) {
  return (
    <>
      <DropdownMenuItem
        onClick={onMoveUp}
        disabled={!canMoveUp}
        aria-label={`Move ${project.name} up`}
      >
        <ArrowUpIcon size={14} />
        Move up
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onMoveDown}
        disabled={!canMoveDown}
        aria-label={`Move ${project.name} down`}
      >
        <ArrowDownIcon size={14} />
        Move down
      </DropdownMenuItem>
    </>
  );
}

type IProjectMenuProps = {
  project: IProject;
  rowKey: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onNewThread: () => void;
  onEdit: () => void;
  onArchive: () => void;
};

function ProjectMenuTrigger({
  project,
  rowKey,
}: {
  project: IProject;
  rowKey: string;
}) {
  const keyboard = useSidebarKeyboardContext();
  return (
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          size="icon-sm"
          className="shell-project-menu size-8 shrink-0 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground dark:hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground"
          data-sidebar-row-menu=""
          tabIndex={keyboard.menuTabIndex(rowKey)}
          aria-label={`Actions for ${project.name}`}
        >
          <MoreHorizontalIcon className="size-4" aria-hidden="true" />
        </Button>
      }
    />
  );
}

function ProjectMenu({
  project,
  rowKey,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onNewThread,
  onEdit,
  onArchive,
}: IProjectMenuProps) {
  return (
    <DropdownMenu>
      <ProjectMenuTrigger project={project} rowKey={rowKey} />
      <DropdownMenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={6}
      >
        <DropdownMenuItem onClick={onNewThread}>
          <MessageSquarePlusIcon size={14} />
          New thread
        </DropdownMenuItem>
        <ProjectMoveItems
          project={project}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
        />
        <DropdownMenuItem onClick={onEdit}>
          <PencilIcon size={14} />
          Edit project
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onArchive}>
          <ArchiveIcon size={14} />
          Archive
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ThreadRows({
  threads,
  state,
  api,
  className,
}: {
  threads: IThreadGroup["threads"];
  state: ShellState;
  api: ShellApi;
  className: string;
}) {
  const activeId =
    state.activeNav === "thread" || state.activeNav === "thread-settings"
      ? state.activeThreadId
      : null;
  const activeIndex = threads.findIndex(thread => activeId === thread.id);
  const { visibleCount, sentinelRef } = useIncrementalList(
    threads.length,
    12,
    activeIndex >= 0 ? activeIndex + 1 : 0,
  );
  const principal = capabilitiesForAccount(state.me, state.home).principal;
  return (
    <div className={className}>
      {threads.slice(0, visibleCount).map(thread => (
        <ThreadRow
          key={thread.id}
          thread={thread}
          active={activeId === thread.id}
          status={threadSidebarStatus(state.home, thread)}
          canRename={principal && thread.kind === "thread"}
          canArchive={principal && thread.kind === "thread"}
          onOpen={() => api.openThread(thread.id)}
          onRename={() => openThreadDialog({ kind: "rename", thread })}
          onArchive={() => openThreadDialog({ kind: "archive", thread })}
          onSettings={() => api.openThreadSettings(thread.id)}
        />
      ))}
      {visibleCount < threads.length ? (
        <div
          ref={sentinelRef}
          className="shell-infinite-sentinel"
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}

function ThreadsCreateMenu({
  api,
  principal,
  canCreateThread,
  onNewProject,
}: {
  api: ShellApi;
  principal: boolean;
  canCreateThread: boolean;
  onNewProject: () => void;
}) {
  const keyboard = useSidebarKeyboardContext();
  if (!principal && !canCreateThread) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-[22px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground dark:hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground"
            {...keyboard.rowProps(sidebarRowKeys.create, "create")}
            aria-label="Create"
            title="Create"
          >
            <PlusIcon className="size-[13px]" aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent className="w-40" align="end" sideOffset={4}>
        {canCreateThread ? (
          <DropdownMenuItem onClick={() => api.openNewThread()}>
            <MessageSquarePlusIcon className="size-4" />
            New thread
          </DropdownMenuItem>
        ) : null}
        {principal ? (
          <DropdownMenuItem onClick={onNewProject}>
            <FolderPlusIcon className="size-4" />
            New project
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProjectSectionHead({
  api,
  principal,
  canCreateThread,
  onNewProject,
}: {
  api: ShellApi;
  principal: boolean;
  canCreateThread: boolean;
  onNewProject: () => void;
}) {
  return (
    <div className="shell-sidebar-section-head">
      <SidebarGroupLabel>Threads</SidebarGroupLabel>
      <ThreadsCreateMenu
        api={api}
        principal={principal}
        canCreateThread={canCreateThread}
        onNewProject={onNewProject}
      />
    </div>
  );
}

type IProjectGroupHeadProps = {
  project: IProject;
  projectKey: string;
  principal: boolean;
  reorder: IProjectReorderControls;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onNewThread: () => void;
  onEdit: () => void;
  onArchive: () => void;
};

function ProjectDragHandle({
  projectId,
  reorder,
}: {
  projectId: string;
  reorder: IProjectReorderControls;
}) {
  if (!reorder.canReorder) return null;
  return (
    <span
      className="shell-project-drag-handle"
      aria-hidden="true"
      title="Drag to reorder"
      onPointerDown={event => reorder.onDragStart(projectId, event)}
    >
      <GripVerticalIcon className="size-3.5" />
    </span>
  );
}

function ProjectGroupHead({
  project,
  projectKey,
  principal,
  reorder,
  canMoveUp,
  canMoveDown,
  onNewThread,
  onEdit,
  onArchive,
}: IProjectGroupHeadProps) {
  const keyboard = useSidebarKeyboardContext();
  return (
    <div className="shell-project-head" data-sidebar-row-wrap="">
      <ProjectDragHandle projectId={project.id} reorder={reorder} />
      <CollapsibleTrigger
        className="shell-project-trigger flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm font-medium text-sidebar-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        {...keyboard.rowProps(projectKey, "project")}
      >
        <ProjectGlyph glyph={project.glyph} color={project.color} />
        <span className="min-w-0 flex-1 truncate">{project.name}</span>
        {principal ? (
          <span className="shell-project-menu-slot" aria-hidden="true" />
        ) : null}
        <ChevronDownIcon
          className="shell-project-chevron size-4"
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      {principal ? (
        <ProjectMenu
          project={project}
          rowKey={projectKey}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onMoveUp={() => reorder.onMove(project.id, -1)}
          onMoveDown={() => reorder.onMove(project.id, 1)}
          onNewThread={onNewThread}
          onEdit={onEdit}
          onArchive={onArchive}
        />
      ) : null}
    </div>
  );
}

type IProjectGroupProps = {
  group: IThreadGroup;
  state: ShellState;
  api: ShellApi;
  principal: boolean;
  reorder: IProjectReorderControls;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onNewThread: (project: IProject) => void;
  onEdit: (project: IProject) => void;
  onArchive: (project: IProject) => void;
};

const projectGroupClass = (
  reorder: IProjectReorderControls,
  projectId: string,
) => {
  const classes = ["shell-project-group"];
  if (reorder.draggingId === projectId) {
    classes.push("shell-project-group--dragging");
  }
  if (reorder.dropTarget?.projectId === projectId) {
    classes.push(`shell-project-group--drop-${reorder.dropTarget.position}`);
  }
  return classes.join(" ");
};

function ProjectGroup({
  group,
  state,
  api,
  principal,
  reorder,
  canMoveUp,
  canMoveDown,
  onNewThread,
  onEdit,
  onArchive,
}: IProjectGroupProps) {
  const keyboard = useSidebarKeyboardContext();
  const project = group.project;
  return (
    <Collapsible
      className={projectGroupClass(reorder, project.id)}
      open={keyboard.isProjectOpen(project.id)}
      onOpenChange={next => keyboard.setProjectOpen(project.id, next)}
      data-project-id={project.id}
    >
      <ProjectGroupHead
        project={project}
        projectKey={sidebarRowKeys.project(project.id)}
        principal={principal}
        reorder={reorder}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onNewThread={() => onNewThread(project)}
        onEdit={() => onEdit(project)}
        onArchive={() => onArchive(project)}
      />
      <CollapsibleContent className="shell-project-panel">
        <ThreadRows
          threads={group.threads}
          state={state}
          api={api}
          className="shell-project-threads"
        />
      </CollapsibleContent>
    </Collapsible>
  );
}

type IProjectCreateResult = { error: string | null; project?: IProject };

type IProjectActions = {
  create: (input: IProjectDraft) => Promise<IProjectCreateResult>;
  update: (projectId: string, input: IProjectDraft) => Promise<string | null>;
  archive: (projectId: string) => Promise<string | null>;
};

const projectActionsFor = (
  workspaceId: string,
  api: ShellApi,
  transport: IShellTransport | undefined,
): IProjectActions => {
  const create = async (
    input: IProjectDraft,
  ): Promise<IProjectCreateResult> => {
    if (!transport?.createProject) {
      return { error: "Projects are unavailable" };
    }
    try {
      const project = await transport.createProject(workspaceId, input);
      api.applyAccountEvent({ type: "project.created", project });
      return { error: null, project };
    } catch (error) {
      return { error: errorText(error) };
    }
  };
  const update = async (projectId: string, input: IProjectDraft) => {
    if (!transport?.updateProject) return "Projects are unavailable";
    try {
      const project = await transport.updateProject(
        workspaceId,
        projectId,
        input,
      );
      api.applyAccountEvent({ type: "project.updated", project });
      return null;
    } catch (error) {
      return errorText(error);
    }
  };
  const archive = async (projectId: string) => {
    if (!transport?.archiveProject) return "Projects are unavailable";
    try {
      const project = await transport.archiveProject(workspaceId, projectId);
      api.applyAccountEvent({ type: "project.updated", project });
      return null;
    } catch (error) {
      return errorText(error);
    }
  };
  return { create, update, archive };
};

function ProjectDialogsOverlay({
  dialog,
  onClose,
  actions,
  onNewThreadForProject,
}: {
  dialog: IShellProjectDialog | null;
  onClose: () => void;
  actions: IProjectActions;
  onNewThreadForProject: (project: IProject) => void;
}) {
  if (!dialog) return null;
  if (dialog.kind === "new") {
    const submit = async (input: IProjectDraft) => {
      const result = await actions.create(input);
      if (!result.error && result.project && dialog.setup) {
        onNewThreadForProject(result.project);
      }
      return result.error;
    };
    return <NewProjectDialog onClose={onClose} onSubmit={submit} />;
  }
  if (dialog.kind === "edit") {
    return (
      <EditProjectDialog
        key={dialog.project.id}
        initial={{
          name: dialog.project.name,
          glyph: dialog.project.glyph,
          color: dialog.project.color,
        }}
        onClose={onClose}
        onSubmit={input => actions.update(dialog.project.id, input)}
      />
    );
  }
  return (
    <ArchiveProjectDialog
      key={dialog.project.id}
      name={dialog.project.name}
      onClose={onClose}
      onConfirm={() => actions.archive(dialog.project.id)}
    />
  );
}

function ProjectGroups({
  projects,
  state,
  api,
  principal,
  reorder,
  onNewThread,
  onEdit,
  onArchive,
}: {
  projects: IThreadGroup[];
  state: ShellState;
  api: ShellApi;
  principal: boolean;
  reorder: IProjectReorderControls;
  onNewThread: (project: IProject) => void;
  onEdit: (project: IProject) => void;
  onArchive: (project: IProject) => void;
}) {
  return (
    <>
      {projects.map((group, index) => (
        <ProjectGroup
          key={group.project.id}
          group={group}
          state={state}
          api={api}
          principal={principal}
          reorder={reorder}
          canMoveUp={index > 0}
          canMoveDown={index < projects.length - 1}
          onNewThread={onNewThread}
          onEdit={onEdit}
          onArchive={onArchive}
        />
      ))}
    </>
  );
}

type IProjectNavProps = {
  state: ShellState;
  api: ShellApi;
  principal: boolean;
  canCreateThread: boolean;
  canReorder: boolean;
  reorderError: string | null;
  unfiled: IThreadGroup["threads"];
  projects: IThreadGroup[];
  onReorder: (projectIds: string[]) => void;
  onNewProject: () => void;
  onNewThread: (project: IProject) => void;
  onEdit: (project: IProject) => void;
  onArchive: (project: IProject) => void;
};

type IProjectNavHeaderProps = {
  api: ShellApi;
  principal: boolean;
  canCreateThread: boolean;
  onNewProject: () => void;
  reorderError: string | null;
  empty: boolean;
};

function ProjectNavHeader({
  api,
  principal,
  canCreateThread,
  onNewProject,
  reorderError,
  empty,
}: IProjectNavHeaderProps) {
  return (
    <>
      <ProjectSectionHead
        api={api}
        principal={principal}
        canCreateThread={canCreateThread}
        onNewProject={onNewProject}
      />
      {reorderError ? (
        <p className="shell-sidebar-error" role="alert">
          {reorderError}
        </p>
      ) : null}
      {empty ? <p className="shell-sidebar-empty">No threads yet.</p> : null}
    </>
  );
}

function ProjectNav({
  state,
  api,
  principal,
  canCreateThread,
  canReorder,
  reorderError,
  unfiled,
  projects,
  onReorder,
  onNewProject,
  onNewThread,
  onEdit,
  onArchive,
}: IProjectNavProps) {
  const empty = unfiled.length === 0 && projects.length === 0;
  const projectIds = projects.map(group => group.project.id);
  const reorder = useProjectReorder(projectIds, canReorder, onReorder);
  return (
    <nav className="shell-projects" aria-label="Projects and threads">
      <ProjectNavHeader
        api={api}
        principal={principal}
        canCreateThread={canCreateThread}
        onNewProject={onNewProject}
        reorderError={reorderError}
        empty={empty}
      />
      <ProjectGroups
        projects={projects}
        state={state}
        api={api}
        principal={principal}
        reorder={reorder}
        onNewThread={onNewThread}
        onEdit={onEdit}
        onArchive={onArchive}
      />
      {unfiled.length > 0 ? (
        <ThreadRows
          threads={unfiled}
          state={state}
          api={api}
          className="shell-unfiled-threads"
        />
      ) : null}
    </nav>
  );
}

function ThreadDialogsOverlay({
  dialog,
  state,
  api,
  transport,
  onClose,
}: {
  dialog: IShellThreadDialog | null;
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  onClose: () => void;
}) {
  if (!dialog || !transport) return null;
  if (dialog.kind === "archive") {
    return (
      <ThreadArchiveDialog
        key={dialog.thread.id}
        thread={dialog.thread}
        active={state.activeThreadId === dialog.thread.id}
        transport={transport}
        api={api}
        onClose={onClose}
      />
    );
  }
  return (
    <RenameThreadDialog
      key={`${dialog.thread.id}-${dialog.thread.title}`}
      thread={dialog.thread}
      transport={transport}
      api={api}
      onClose={onClose}
    />
  );
}

const useSidebarProjectDialog = () => {
  const [dialog, setDialog] = React.useState<IShellProjectDialog | null>(null);
  React.useEffect(() => onProjectDialog(setDialog), []);
  return { dialog, setDialog };
};

const useProjectFocusBridge = () => {
  React.useEffect(
    () =>
      onFocusProject(projectId => {
        window.requestAnimationFrame(() => {
          const group = Array.from(
            document.querySelectorAll<HTMLElement>("[data-project-id]"),
          ).find(element => element.dataset.projectId === projectId);
          const trigger = group?.querySelector<HTMLButtonElement>(
            ".shell-project-trigger",
          );
          if (!trigger) return;
          if (trigger.getAttribute("aria-expanded") === "false")
            trigger.click();
          trigger.scrollIntoView({ block: "nearest" });
          trigger.focus({ preventScroll: true });
        });
      }),
    [],
  );
};

type IProjectListProps = {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
};

const useProjectOrderAction = (
  home: ShellState["home"],
  api: ShellApi,
  transport?: IShellTransport,
) => {
  const [error, setError] = React.useState<string | null>(null);
  const reorderProjects = transport?.reorderProjects;
  const reorder = (projectIds: string[]) => {
    if (!home || !reorderProjects) return;
    const workspaceId = home.workspace.id;
    const previous = home.projects.map(project => project.id);
    if (previous.every((id, index) => id === projectIds[index])) return;
    api.applyAccountEvent({
      type: "project.reordered",
      workspaceId,
      projectIds,
    });
    setError(null);
    void reorderProjects(workspaceId, { projectIds })
      .then(ordered => {
        api.applyAccountEvent({
          type: "project.reordered",
          workspaceId,
          projectIds: ordered.map(project => project.id),
        });
      })
      .catch(caught => {
        api.applyAccountEvent({
          type: "project.reordered",
          workspaceId,
          projectIds: previous,
        });
        setError(errorText(caught));
      });
  };
  return { reorder, error, available: Boolean(reorderProjects) };
};

export function ProjectList({ state, api, transport }: IProjectListProps) {
  const { dialog, setDialog } = useSidebarProjectDialog();
  const [threadDialog, setThreadDialog] =
    React.useState<IShellThreadDialog | null>(null);
  React.useEffect(() => onThreadDialog(setThreadDialog), []);
  useProjectFocusBridge();
  const reorderState = useProjectOrderAction(state.home, api, transport);
  const home = state.home;
  if (!home) return null;
  const capabilities = capabilitiesForAccount(state.me, home);
  const { unfiled, projects } = groupThreads(home.projects, home.threads);
  return (
    <>
      <ProjectNav
        state={state}
        api={api}
        principal={capabilities.principal}
        canCreateThread={capabilities.createThread}
        canReorder={capabilities.principal && reorderState.available}
        reorderError={reorderState.error}
        unfiled={unfiled}
        projects={projects}
        onReorder={reorderState.reorder}
        onNewProject={() => setDialog({ kind: "new" })}
        onNewThread={project => api.openNewThread(project.id)}
        onEdit={project => setDialog({ kind: "edit", project })}
        onArchive={project => setDialog({ kind: "archive", project })}
      />
      <ProjectDialogsOverlay
        dialog={dialog}
        onClose={() => setDialog(null)}
        actions={projectActionsFor(home.workspace.id, api, transport)}
        onNewThreadForProject={project => {
          focusProjectInSidebar(project.id);
          api.openNewThread(project.id);
        }}
      />
      <ThreadDialogsOverlay
        dialog={threadDialog}
        state={state}
        api={api}
        transport={transport}
        onClose={() => setThreadDialog(null)}
      />
    </>
  );
}
