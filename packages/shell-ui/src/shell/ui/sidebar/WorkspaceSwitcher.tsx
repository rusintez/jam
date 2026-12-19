import * as React from "react";
import { Button } from "@/components/ui/button";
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
  ...props
}: React.ComponentProps<typeof Button> & {
  currentName: string;
  currentImageUrl?: string | null;
}) {
  return (
    <Button
      variant="ghost"
      {...props}
      className="h-auto w-full justify-start gap-2 border-0 px-2 py-1.5 text-[length:var(--shell-font-size)] font-medium hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-expanded:bg-background aria-expanded:font-semibold aria-expanded:text-foreground aria-expanded:shadow-sm aria-expanded:ring-1 aria-expanded:ring-sidebar-border data-popup-open:bg-background data-popup-open:font-semibold data-popup-open:text-foreground data-popup-open:shadow-sm data-popup-open:ring-1 data-popup-open:ring-sidebar-border [--radius:0.5rem]"
    >
      <WorkspaceIcon imageUrl={currentImageUrl} />
      <span className="min-w-0 flex-1 truncate text-left font-medium">
        {currentName || "Workspace"}
      </span>
      <ChevronDownIcon
        className="size-3.5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
    </Button>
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
          <span className="min-w-0 flex-1 truncate font-medium">
            {workspace.name}
          </span>
          {workspace.id === currentId ? (
            <CheckIcon className="ml-auto size-4" aria-hidden="true" />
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
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Manage</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => onAction(ACTION_NEW)}>
          <PlusIcon className="size-4" />
          New workspace
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onAction(ACTION_SETTINGS)}>
          <SettingsIcon className="size-4" />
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
      className="w-60 [--radius:0.5rem]"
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
          <DropdownMenuSeparator />
          <p className="px-1.5 py-1 text-xs leading-relaxed text-muted-foreground">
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
      <DropdownMenuTrigger
        render={
          <WorkspaceTrigger
            currentName={currentName}
            currentImageUrl={currentImageUrl}
          />
        }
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
