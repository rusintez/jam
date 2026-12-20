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
import type {
  ISandboxSummary,
  IThreadResourceLink,
} from "@uikit/shell-api/contracts";
import {
  MoreHorizontalIcon,
  PlusIcon,
  TerminalIcon,
  XIcon,
} from "lucide-react";
import { CONTEXT_MENU_COLLISION_AVOIDANCE } from "../../engine/context";

export function WorkspaceMenu({
  workspace,
  busy,
  onOpenShell,
  onRemove,
}: {
  workspace: IThreadResourceLink;
  busy: boolean;
  onOpenShell: () => void;
  onRemove?: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="shell-context-row-menu"
            aria-label={`Actions for ${workspace.name}`}
            title="Workspace actions"
          >
            <MoreHorizontalIcon size={14} aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={6}
        collisionAvoidance={CONTEXT_MENU_COLLISION_AVOIDANCE}
      >
        <DropdownMenuItem disabled={busy} onClick={onOpenShell}>
          <TerminalIcon size={14} />
          Shell
        </DropdownMenuItem>
        {onRemove ? (
          <DropdownMenuItem
            variant="destructive"
            disabled={busy}
            onClick={onRemove}
          >
            <XIcon size={14} />
            {busy ? "Removing…" : "Remove from thread"}
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AvailableWorkspaceItems({
  available,
  onLink,
}: {
  available: readonly ISandboxSummary[];
  onLink: (sandboxId: string) => void;
}) {
  if (available.length === 0) return null;
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel>Link workspace</DropdownMenuLabel>
        {available.map(sandbox => (
          <DropdownMenuItem key={sandbox.id} onClick={() => onLink(sandbox.id)}>
            <TerminalIcon size={14} />
            {sandbox.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
    </>
  );
}

export function WorkspaceAddMenu({
  available,
  disabled,
  onLink,
  onNew,
}: {
  available: readonly ISandboxSummary[];
  disabled: boolean;
  onLink: (sandboxId: string) => void;
  onNew: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="shell-context-section-add"
            aria-label="Add workspace"
            title="Add workspace"
            disabled={disabled}
          >
            <PlusIcon size={14} aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={6}
        collisionAvoidance={CONTEXT_MENU_COLLISION_AVOIDANCE}
      >
        <AvailableWorkspaceItems available={available} onLink={onLink} />
        <DropdownMenuItem onClick={onNew}>
          <PlusIcon size={14} />
          New workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
