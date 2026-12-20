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

const STATUS_LABEL: Record<IThreadSidebarStatus, string> = {
  working: "Breezy is working",
  approval: "Waiting for approval",
  unread: "New reply from Breezy",
};

function ThreadRowMenu({
  thread,
  canRename,
  canArchive,
  onRename,
  onArchive,
  onSettings,
}: {
  thread: IThreadSummary;
  canRename: boolean;
  canArchive: boolean;
  onRename: () => void;
  onArchive: () => void;
  onSettings: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="shell-thread-menu"
            aria-label={`Actions for ${thread.title}`}
          >
            <MoreHorizontalIcon size={14} aria-hidden="true" />
          </Button>
        }
      />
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
  return (
    <div className="shell-thread-row-wrap">
      <SidebarMenuButton
        isActive={active}
        className="shell-thread-row-button h-auto min-h-7 justify-start whitespace-normal px-2 py-1.5"
        aria-current={active ? "page" : undefined}
        onClick={onOpen}
      >
        <span className="shell-thread-row-top">
          <span className="shell-thread-row-title">{thread.title}</span>
          {thread.readOnly ? (
            <span className="shell-readonly-mark" title="Read-only thread">
              <LockIcon size={12} aria-hidden="true" />
            </span>
          ) : null}
          <ThreadStatusMark status={status} />
        </span>
      </SidebarMenuButton>
      <ThreadRowMenu
        thread={thread}
        canRename={canRename}
        canArchive={canArchive}
        onRename={onRename}
        onArchive={onArchive}
        onSettings={onSettings}
      />
    </div>
  );
}
