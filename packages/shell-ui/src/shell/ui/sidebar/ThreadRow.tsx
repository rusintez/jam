import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import {
  ArchiveIcon,
  LockIcon,
  MoreHorizontalIcon,
  PencilIcon,
  SettingsIcon,
} from "lucide-react";
import type { IThreadSidebarStatus } from "../../engine/threads";
import { sidebarRowKeys, useSidebarKeyboardContext } from "./SidebarKeyboard";

const STATUS_LABEL: Record<IThreadSidebarStatus, string> = {
  working: "Breezy is working",
  approval: "Waiting for approval",
  unread: "New reply from Breezy",
};

type IThreadRowMenuProps = {
  thread: IThreadSummary;
  rowKey: string;
  canRename: boolean;
  canArchive: boolean;
  onRename: () => void;
  onArchive: () => void;
  onSettings: () => void;
};
function ThreadRowMenuItems({
  canRename,
  canArchive,
  onRename,
  onArchive,
  onSettings,
}: Omit<IThreadRowMenuProps, "thread" | "rowKey">) {
  return (
    <DropdownMenuContent className="w-44" align="end" sideOffset={4}>
      {canRename ? (
        <DropdownMenuItem onClick={onRename}>
          <PencilIcon size={14} />
          Rename thread
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem onClick={onSettings}>
        <SettingsIcon size={14} />
        Thread settings
      </DropdownMenuItem>
      {canArchive ? (
        <DropdownMenuItem onClick={onArchive}>
          <ArchiveIcon size={14} />
          Archive thread
        </DropdownMenuItem>
      ) : null}
    </DropdownMenuContent>
  );
}
function ThreadRowMenu(props: IThreadRowMenuProps) {
  const keyboard = useSidebarKeyboardContext();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="shell-thread-menu"
            data-sidebar-row-menu=""
            tabIndex={keyboard.menuTabIndex(props.rowKey)}
            aria-label={`Actions for ${props.thread.title}`}
          >
            <MoreHorizontalIcon size={14} aria-hidden="true" />
          </Button>
        }
      />
      <ThreadRowMenuItems {...props} />
    </DropdownMenu>
  );
}

function ThreadStatusMark({ status }: { status: IThreadSidebarStatus | null }) {
  if (!status) return null;
  return (
    <span
      className="shell-thread-status"
      data-status={status}
      aria-label={STATUS_LABEL[status]}
      title={STATUS_LABEL[status]}
    >
      {status === "working" ? (
        <span className="shell-thread-status-spinner" aria-hidden="true" />
      ) : (
        <span className="shell-thread-status-dot" aria-hidden="true" />
      )}
    </span>
  );
}

function ThreadRowLabel({
  thread,
  status,
}: {
  thread: IThreadSummary;
  status: IThreadSidebarStatus | null;
}) {
  return (
    <span className="shell-thread-row-top">
      <span className="shell-thread-row-title">{thread.title}</span>
      {thread.readOnly ? (
        <span className="shell-readonly-mark" title="Read-only thread">
          <LockIcon size={12} aria-hidden="true" />
        </span>
      ) : null}
      <ThreadStatusMark status={status} />
    </span>
  );
}
export function ThreadRow({
  thread,
  active,
  status,
  canRename,
  canArchive,
  onOpen,
  onRename,
  onArchive,
  onSettings,
}: {
  thread: IThreadSummary;
  active: boolean;
  status: IThreadSidebarStatus | null;
  canRename: boolean;
  canArchive: boolean;
  onOpen: () => void;
  onRename: () => void;
  onArchive: () => void;
  onSettings: () => void;
}) {
  const keyboard = useSidebarKeyboardContext();
  const rowKey = sidebarRowKeys.thread(thread.id);
  const parentKey = thread.projectId
    ? sidebarRowKeys.project(thread.projectId)
    : null;
  return (
    <div className="shell-thread-row-wrap" data-sidebar-row-wrap="">
      <SidebarMenuButton
        isActive={active}
        className="shell-thread-row-button h-auto min-h-7 justify-start whitespace-normal px-2 py-1.5"
        {...keyboard.rowProps(rowKey, "thread", parentKey)}
        aria-current={active ? "page" : undefined}
        onClick={onOpen}
      >
        <ThreadRowLabel thread={thread} status={status} />
      </SidebarMenuButton>
      <ThreadRowMenu
        thread={thread}
        rowKey={rowKey}
        canRename={canRename}
        canArchive={canArchive}
        onRename={onRename}
        onArchive={onArchive}
        onSettings={onSettings}
      />
    </div>
  );
}
