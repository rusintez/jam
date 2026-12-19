import * as React from "react";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import { LockIcon } from "lucide-react";
import type { IThreadSidebarStatus } from "../../engine/threads";

const STATUS_LABEL: Record<IThreadSidebarStatus, string> = {
  working: "Breezy is working",
  approval: "Waiting for approval",
  unread: "New reply from Breezy",
};

export function ThreadRow({
  thread,
  active,
  status,
  onOpen,
}: {
  thread: IThreadSummary;
  active: boolean;
  status: IThreadSidebarStatus | null;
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
        {status ? (
          <span
            className="shell-thread-status"
            data-status={status}
            aria-label={STATUS_LABEL[status]}
            title={STATUS_LABEL[status]}
          >
            {status === "working" ? (
              <span
                className="shell-thread-status-spinner"
                aria-hidden="true"
              />
            ) : (
              <span className="shell-thread-status-dot" aria-hidden="true" />
            )}
          </span>
        ) : null}
      </span>
    </SidebarMenuButton>
  );
}
