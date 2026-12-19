import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IProject } from "@uikit/shell-api/contracts";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ChevronDownIcon,
  FolderPlusIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { capabilitiesForWorkspace } from "../../engine/permissions";
import { groupThreads, type IThreadGroup } from "../../engine/threads";
import { ThreadRow } from "./ThreadRow";
import {
  DeleteProjectDialog,
  NewProjectDialog,
  RenameProjectDialog,
} from "./ProjectDialogs";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

type IProjectDialog =
  | { kind: "new" }
  | { kind: "rename"; project: IProject }
  | { kind: "delete"; project: IProject }
  | null;

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

function ProjectMenu({
  project,
  onRename,
  onDelete,
}: {
  project: IProject;
  onRename: () => void;
  onDelete: () => void;
}) {
  const onAction = (value: string) => {
    if (value === "rename") onRename();
    if (value === "delete") onDelete();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="shell-project-menu-trigger"
        aria-label={`Actions for ${project.name}`}
      >
        <MoreHorizontalIcon size={15} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={6}
      >
        <DropdownMenuItem onClick={() => onAction("rename")}>
          <PencilIcon size={14} />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onAction("delete")}>
          <Trash2Icon size={14} />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProjectThreadRows({
  group,
  state,
  api,
}: {
  group: IThreadGroup;
  state: ShellState;
  api: ShellApi;
}) {
  return (
    <div className="shell-project-threads">
      {group.threads.map(thread => (
        <ThreadRow
          key={thread.id}
          thread={thread}
          active={
            state.activeNav === "thread" && state.activeThreadId === thread.id
          }
          onOpen={() => api.openThread(thread.id)}
        />
      ))}
    </div>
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
      <span className="shell-sidebar-section-label">Threads</span>
      <div className="shell-sidebar-section-actions">
        {canCreateThread ? (
          <Button
            className="shell-sidebar-add-button"
            aria-label="New thread"
            title="New thread"
            onClick={() => api.openNewThread()}
          >
            <PlusIcon size={14} aria-hidden="true" />
          </Button>
        ) : null}
        {principal ? (
          <Button
            className="shell-sidebar-add-button"
            aria-label="New project"
            title="New project"
            onClick={onNewProject}
          >
            <FolderPlusIcon size={14} aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function ProjectGroup({
  group,
  state,
  api,
  principal,
  onRename,
  onDelete,
}: {
  group: IThreadGroup;
  state: ShellState;
  api: ShellApi;
  principal: boolean;
  onRename: (project: IProject) => void;
  onDelete: (project: IProject) => void;
}) {
  const project = group.project;
  return (
    <Collapsible className="shell-project-group" defaultOpen>
      <div className="shell-project-head">
        <CollapsibleTrigger className="shell-project-trigger">
          <ChevronDownIcon
            className="shell-project-chevron"
            size={13}
            aria-hidden="true"
          />
          <span className="shell-project-title">
            {project ? project.name : "Unfiled"}
          </span>
        </CollapsibleTrigger>
        {project && principal ? (
          <ProjectMenu
            project={project}
            onRename={() => onRename(project)}
            onDelete={() => onDelete(project)}
          />
        ) : null}
      </div>
      <CollapsibleContent className="shell-project-panel">
        <ProjectThreadRows group={group} state={state} api={api} />
      </CollapsibleContent>
    </Collapsible>
  );
}

type IProjectActions = {
  create: (name: string) => Promise<string | null>;
  rename: (projectId: string, name: string) => Promise<string | null>;
  remove: (projectId: string) => Promise<string | null>;
};

const projectActionsFor = (
  workspaceId: string,
  api: ShellApi,
  transport: IShellTransport | undefined,
): IProjectActions => {
  const create = async (name: string) => {
    if (!transport?.createProject) return "Projects are unavailable";
    try {
      const project = await transport.createProject(workspaceId, { name });
      api.applyWorkspaceEvent({ type: "project.created", project });
      return null;
    } catch (error) {
      return errorText(error);
    }
  };
  const rename = async (projectId: string, name: string) => {
    if (!transport?.renameProject) return "Projects are unavailable";
    try {
      const project = await transport.renameProject(workspaceId, projectId, {
        name,
      });
      api.applyWorkspaceEvent({ type: "project.updated", project });
      return null;
    } catch (error) {
      return errorText(error);
    }
  };
  const remove = async (projectId: string) => {
    if (!transport?.deleteProject) return "Projects are unavailable";
    try {
      await transport.deleteProject(workspaceId, projectId);
      api.applyWorkspaceEvent({ type: "project.deleted", projectId });
      return null;
    } catch (error) {
      return errorText(error);
    }
  };
  return { create, rename, remove };
};

function ProjectDialogsOverlay({
  dialog,
  onClose,
  actions,
}: {
  dialog: IProjectDialog;
  onClose: () => void;
  actions: IProjectActions;
}) {
  if (!dialog) return null;
  if (dialog.kind === "new") {
    return <NewProjectDialog onClose={onClose} onSubmit={actions.create} />;
  }
  if (dialog.kind === "rename") {
    return (
      <RenameProjectDialog
        key={dialog.project.id}
        initialName={dialog.project.name}
        onClose={onClose}
        onSubmit={name => actions.rename(dialog.project.id, name)}
      />
    );
  }
  return (
    <DeleteProjectDialog
      key={dialog.project.id}
      name={dialog.project.name}
      onClose={onClose}
      onConfirm={() => actions.remove(dialog.project.id)}
    />
  );
}

export function ProjectList({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
}) {
  const [dialog, setDialog] = React.useState<IProjectDialog>(null);
  const home = state.home;
  if (!home) return null;
  const capabilities = capabilitiesForWorkspace(state.me, home);
  const principal = capabilities.principal;
  const groups = groupThreads(home.projects, home.threads);
  const actions = projectActionsFor(home.workspace.id, api, transport);
  return (
    <>
      <nav className="shell-projects" aria-label="Projects and threads">
        <ProjectSectionHead
          api={api}
          principal={principal}
          canCreateThread={capabilities.createThread}
          onNewProject={() => setDialog({ kind: "new" })}
        />
        {groups.length === 0 ? (
          <p className="shell-sidebar-empty">No threads yet.</p>
        ) : null}
        {groups.map(group => (
          <ProjectGroup
            key={group.project?.id ?? "ungrouped"}
            group={group}
            state={state}
            api={api}
            principal={principal}
            onRename={project => setDialog({ kind: "rename", project })}
            onDelete={project => setDialog({ kind: "delete", project })}
          />
        ))}
      </nav>
      <ProjectDialogsOverlay
        dialog={dialog}
        onClose={() => setDialog(null)}
        actions={actions}
      />
    </>
  );
}
