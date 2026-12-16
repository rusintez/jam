import * as React from "react";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuItemIcon,
  MenuSeparator,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import {
  ExternalLinkIcon,
  MonitorIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";

function MenuItems({ includeOpen }: { includeOpen?: boolean }) {
  return (
    <>
      {includeOpen ? (
        <MenuItem value="open">
          <MenuItemIcon>
            <ExternalLinkIcon size={14} />
          </MenuItemIcon>
          Open workspace
        </MenuItem>
      ) : null}
      <MenuItem value="desktop">
        <MenuItemIcon>
          <MonitorIcon size={14} />
        </MenuItemIcon>
        Open desktop
      </MenuItem>
      <MenuSeparator className="shell-menu-separator" />
      <MenuItem value="rename">
        <MenuItemIcon>
          <PencilIcon size={14} />
        </MenuItemIcon>
        Rename
      </MenuItem>
      <MenuItem value="delete">
        <MenuItemIcon>
          <Trash2Icon size={14} />
        </MenuItemIcon>
        Delete
      </MenuItem>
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
    <Menu onAction={onAction}>
      <MenuTrigger
        className="shell-workspace-menu-trigger"
        aria-label={`Actions for ${name}`}
      >
        <MoreHorizontalIcon size={16} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={6}
        collisionPadding={10}
      >
        <MenuItems includeOpen={includeOpen} />
      </MenuContent>
    </Menu>
  );
}
