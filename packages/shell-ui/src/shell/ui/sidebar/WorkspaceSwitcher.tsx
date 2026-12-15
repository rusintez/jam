import * as React from "react";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import type { IWorkspaceSummary } from "@uikit/shell-api/contracts";
import { Building2Icon, CheckIcon, ChevronDownIcon } from "lucide-react";
import { workspaceRoleLabel } from "../../engine/workspaces";

function WorkspaceTrigger({
  currentName,
  isPrincipal,
}: {
  currentName: string;
  isPrincipal: boolean;
}) {
  return (
    <MenuTrigger className="shell-workspace-trigger">
      <span className="shell-workspace-mark" aria-hidden="true">
        <Building2Icon size={15} />
      </span>
      <span className="shell-workspace-label">
        <strong>{currentName || "Workspace"}</strong>
        <span>{isPrincipal ? "Principal" : "Teammate"} workspace</span>
      </span>
      <ChevronDownIcon
        className="shell-workspace-chevron"
        size={14}
        aria-hidden="true"
      />
    </MenuTrigger>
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
      className="shell-popup shell-workspace-menu"
      align="start"
      sideOffset={6}
      collisionPadding={10}
    >
      <MenuGroup>
        <MenuGroupLabel className="shell-menu-label">Workspaces</MenuGroupLabel>
        {workspaces.map(workspace => (
          <MenuItem
            key={workspace.id}
            value={workspace.id}
            label={workspace.name}
            className="shell-menu-item shell-workspace-menu-item"
          >
            <span className="shell-workspace-menu-dot" aria-hidden="true" />
            <span className="shell-workspace-menu-copy">
              <strong>{workspace.name}</strong>
              <span>{workspaceRoleLabel(workspace)}</span>
            </span>
            {workspace.id === currentId ? (
              <CheckIcon
                className="shell-menu-check"
                size={14}
                aria-hidden="true"
              />
            ) : null}
          </MenuItem>
        ))}
      </MenuGroup>
      <MenuSeparator className="shell-menu-separator" />
      <p className="shell-workspace-menu-note">
        {isPrincipal
          ? "Workspace management and billing arrive with the API."
          : "You only see workspaces with threads shared with you."}
      </p>
    </MenuContent>
  );
}

export function WorkspaceSwitcher({
  workspaces,
  currentId,
  currentName,
  isPrincipal,
  onSelect,
}: {
  workspaces: readonly IWorkspaceSummary[];
  currentId: string | null;
  currentName: string;
  isPrincipal: boolean;
  onSelect: (workspaceId: string) => void;
}) {
  return (
    <Menu onAction={value => onSelect(String(value))}>
      <WorkspaceTrigger currentName={currentName} isPrincipal={isPrincipal} />
      <WorkspaceMenuContent
        workspaces={workspaces}
        currentId={currentId}
        isPrincipal={isPrincipal}
      />
    </Menu>
  );
}
