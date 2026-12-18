import * as React from "react";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuSeparator,
  MenuTrigger,
} from "@ui-sdk/react/menu";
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
    <MenuTrigger className="shell-workspace-trigger">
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
    </MenuTrigger>
  );
}

function WorkspaceList({
  workspaces,
  currentId,
}: {
  workspaces: readonly IWorkspaceSummary[];
  currentId: string | null;
}) {
  return (
    <MenuGroup>
      <MenuGroupLabel>Workspaces</MenuGroupLabel>
      {workspaces.map(workspace => (
        <MenuItem
          key={workspace.id}
          value={workspace.id}
          label={workspace.name}
        >
          <WorkspaceIcon imageUrl={workspace.imageUrl} />
          <span className="shell-workspace-menu-copy">
            <strong>{workspace.name}</strong>
            <span>{workspaceRoleLabel(workspace)}</span>
          </span>
          {workspace.id === currentId ? (
            <CheckIcon size={14} aria-hidden="true" />
          ) : null}
        </MenuItem>
      ))}
    </MenuGroup>
  );
}

function WorkspaceMenuActions() {
  return (
    <>
      <MenuSeparator className="shell-menu-separator" />
      <MenuGroup>
        <MenuGroupLabel>Manage</MenuGroupLabel>
        <MenuItem value={ACTION_NEW}>
          <MenuItemIcon>
            <PlusIcon size={14} />
          </MenuItemIcon>
          New workspace
        </MenuItem>
        <MenuItem value={ACTION_SETTINGS}>
          <MenuItemIcon>
            <SettingsIcon size={14} />
          </MenuItemIcon>
          Workspace settings
        </MenuItem>
      </MenuGroup>
    </>
  );
}

function WorkspaceMenuContent({
  workspaces,
  currentId,
  isPrincipal,
}: {
  workspaces: readonly IWorkspaceSummary[];
  currentId: string | null;
  isPrincipal: boolean;
}) {
  return (
    <MenuContent
      className="shell-workspace-menu"
      align="start"
      sideOffset={6}
      collisionPadding={10}
    >
      <WorkspaceList workspaces={workspaces} currentId={currentId} />
      {isPrincipal ? (
        <WorkspaceMenuActions />
      ) : (
        <>
          <MenuSeparator className="shell-menu-separator" />
          <p className="shell-menu-note">
            You only see workspaces with threads shared with you.
          </p>
        </>
      )}
    </MenuContent>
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
    <Menu onAction={onAction}>
      <WorkspaceTrigger
        currentName={currentName}
        currentImageUrl={currentImageUrl}
        isPrincipal={isPrincipal}
      />
      <WorkspaceMenuContent
        workspaces={workspaces}
        currentId={currentId}
        isPrincipal={isPrincipal}
      />
    </Menu>
  );
}
