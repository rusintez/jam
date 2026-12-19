import * as React from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ExternalLinkIcon,
  MonitorIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";

function MenuItems({
  includeOpen,
  onAction,
}: {
  includeOpen?: boolean;
  onAction: (value: string) => void;
}) {
  return (
    <>
      {includeOpen ? (
        <DropdownMenuItem onClick={() => onAction("open")}>
          <ExternalLinkIcon size={14} />
          Open workspace
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem onClick={() => onAction("desktop")}>
        <MonitorIcon size={14} />
        Open desktop
      </DropdownMenuItem>
      <DropdownMenuSeparator className="shell-menu-separator" />
      <DropdownMenuItem onClick={() => onAction("rename")}>
        <PencilIcon size={14} />
        Rename
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onAction("delete")}>
        <Trash2Icon size={14} />
        Delete
      </DropdownMenuItem>
    </>
  );
}

export function WorkspaceActionsMenu({
  name,
  includeOpen,
  onOpen,
  onDesktop,
  onRename,
  onDelete,
}: {
  name: string;
  includeOpen?: boolean;
  onOpen?: () => void;
  onDesktop: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const onAction = (value: string) => {
    if (value === "open") onOpen?.();
    if (value === "desktop") onDesktop();
    if (value === "rename") onRename();
    if (value === "delete") onDelete();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="shell-workspace-menu-trigger"
        aria-label={`Actions for ${name}`}
      >
        <MoreHorizontalIcon size={16} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={6}
      >
        <MenuItems includeOpen={includeOpen} onAction={onAction} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
