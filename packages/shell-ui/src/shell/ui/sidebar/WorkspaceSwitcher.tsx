import * as React from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { IWorkspaceSummary } from "@uikit/shell-api/contracts";
import {
  Building2Icon,
  CheckIcon,
  ChevronDownIcon,
  PlusIcon,
  SettingsIcon,
} from "lucide-react";
import { workspaceRoleLabel } from "../../engine/workspaces";

const ACTION_NEW = "__new_workspace";
const ACTION_SETTINGS = "__workspace_settings";

function WorkspaceIcon({ imageUrl }: { imageUrl?: string | null }) {
  return imageUrl ? (
    <img
      className="shell-workspace-image"
      src={imageUrl}
      alt=""
      aria-hidden="true"
    />
  ) : (
    <Building2Icon size={15} aria-hidden="true" />
  );
}

function WorkspaceTrigger({
  currentName,
  currentImageUrl,
  isPrincipal,
}: {
  currentName: string;
  currentImageUrl?: string | null;
  isPrincipal: boolean;
}) {
  return (
    <DropdownMenuTrigger className="shell-workspace-trigger">
      <WorkspaceIcon imageUrl={currentImageUrl} />
      <span className="shell-workspace-label">
        <strong>{currentName || "Workspace"}</strong>
        <span>{isPrincipal ? "Principal" : "Member"} workspace</span>
      </span>
      <ChevronDownIcon
        className="shell-workspace-chevron"
        size={14}
        aria-hidden="true"
      />
    </DropdownMenuTrigger>
  );
}

function WorkspaceList({
  workspaces,
  currentId,
  onAction,
}: {
  workspaces: readonly IWorkspaceSummary[];
  currentId: string | null;
  onAction: (value: string) => void;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
      {workspaces.map(workspace => (
        <DropdownMenuItem
          key={workspace.id}
          onClick={() => onAction(workspace.id)}
        >
          <WorkspaceIcon imageUrl={workspace.imageUrl} />
          <span className="shell-workspace-menu-copy">
            <strong>{workspace.name}</strong>
            <span>{workspaceRoleLabel(workspace)}</span>
          </span>
          {workspace.id === currentId ? (
            <CheckIcon size={14} aria-hidden="true" />
          ) : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}

function WorkspaceMenuActions({
  onAction,
}: {
  onAction: (value: string) => void;
}) {
  return (
    <>
      <DropdownMenuSeparator className="shell-menu-separator" />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Manage</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => onAction(ACTION_NEW)}>
          <PlusIcon size={14} />
          New workspace
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onAction(ACTION_SETTINGS)}>
          <SettingsIcon size={14} />
          Workspace settings
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  );
}

function WorkspaceMenuContent({
  workspaces,
  currentId,
  isPrincipal,
  onAction,
}: {
  workspaces: readonly IWorkspaceSummary[];
  currentId: string | null;
  isPrincipal: boolean;
  onAction: (value: string) => void;
}) {
  return (
    <DropdownMenuContent
      className="shell-workspace-menu"
      align="start"
      sideOffset={6}
    >
      <WorkspaceList
        workspaces={workspaces}
        currentId={currentId}
        onAction={onAction}
      />
      {isPrincipal ? (
        <WorkspaceMenuActions onAction={onAction} />
      ) : (
        <>
          <DropdownMenuSeparator className="shell-menu-separator" />
          <p className="shell-menu-note">
            You only see workspaces with threads shared with you.
          </p>
        </>
      )}
    </DropdownMenuContent>
  );
}

export function WorkspaceSwitcher({
  workspaces,
  currentId,
  currentName,
  currentImageUrl,
  isPrincipal,
  onSelect,
  onSettings,
  onNew,
}: {
  workspaces: readonly IWorkspaceSummary[];
  currentId: string | null;
  currentName: string;
  currentImageUrl?: string | null;
  isPrincipal: boolean;
  onSelect: (workspaceId: string) => void;
  onSettings: () => void;
  onNew: () => void;
}) {
  const onAction = (value: string) => {
    if (value === ACTION_NEW) return onNew();
    if (value === ACTION_SETTINGS) return onSettings();
    onSelect(value);
  };
  return (
    <DropdownMenu>
      <WorkspaceTrigger
        currentName={currentName}
        currentImageUrl={currentImageUrl}
        isPrincipal={isPrincipal}
      />
      <WorkspaceMenuContent
        workspaces={workspaces}
        currentId={currentId}
        isPrincipal={isPrincipal}
        onAction={onAction}
      />
    </DropdownMenu>
  );
}
