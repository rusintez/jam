import type { ICapabilities, IThreadSummary } from "@uikit/shell-api/contracts";

export type IShellNavItem = "inbox" | "cos" | "library";

export const visibleNavItems = (
  capabilities: ICapabilities,
): IShellNavItem[] => {
  const items: IShellNavItem[] = ["inbox"];
  if (capabilities.cos) items.push("cos");
  if (capabilities.library) items.push("library");
  return items;
};

export const canWriteThreadUi = (
  thread: Pick<IThreadSummary, "kind" | "readOnly">,
  capabilities: ICapabilities,
) => {
  if (thread.readOnly) return false;
  if (capabilities.principal) return true;
  return capabilities.principal === false && thread.kind === "thread";
};

export const canInviteToThreadUi = (
  thread: Pick<IThreadSummary, "kind" | "readOnly">,
  capabilities: ICapabilities,
) =>
  capabilities.inviteToThread && thread.kind === "thread" && !thread.readOnly;

export const canManageWorkspaceUi = (capabilities: ICapabilities) =>
  capabilities.manageWorkspace;
