import type {
  ICapabilities,
  IMeResponse,
  IThreadSummary,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";

export type IShellNavItem = "inbox" | "cos" | "library" | "drive";

const MEMBER_CAPABILITIES: ICapabilities = {
  principal: false,
  cos: false,
  library: false,
  manageWorkspace: false,
  createThread: false,
  inviteToThread: false,
  linkResources: false,
};

export const capabilitiesForWorkspace = (
  me: IMeResponse | null | undefined,
  home: IWorkspaceHome | null | undefined,
): ICapabilities => {
  if (!me || !home) return MEMBER_CAPABILITIES;
  if (!me.isPrincipal || home.role !== "principal") {
    return MEMBER_CAPABILITIES;
  }
  return me.capabilities;
};

export const isWorkspacePrincipal = (
  me: IMeResponse | null | undefined,
  home: IWorkspaceHome | null | undefined,
) => Boolean(me?.isPrincipal && home?.role === "principal");

export const visibleNavItems = (
  capabilities: ICapabilities,
): IShellNavItem[] => {
  const items: IShellNavItem[] = ["inbox"];
  if (capabilities.cos) items.push("cos");
  if (capabilities.library) items.push("library");
  items.push("drive");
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
