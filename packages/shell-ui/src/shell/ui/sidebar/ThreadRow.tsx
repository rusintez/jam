import * as React from "react";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import { LockIcon, UsersIcon } from "lucide-react";

export function ThreadRow({
  thread,
  active,
  onOpen,
}: {
  thread: IThreadSummary;
  active: boolean;
  onOpen: () => void;
}) {
  return (
    <SidebarMenuButton
      isActive={active}
      className="h-auto min-h-7 justify-start whitespace-normal px-2 py-1.5"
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
        {thread.collaborators.length > 1 ? (
          <span
            className="shell-thread-row-people"
            aria-label={`${thread.collaborators.length} collaborators`}
            title={`${thread.collaborators.length} collaborators`}
          >
            <UsersIcon size={12} aria-hidden="true" />
            <span>{thread.collaborators.length}</span>
          </span>
        ) : null}
      </span>
    </SidebarMenuButton>
  );
}
