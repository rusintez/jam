import type { IWorkspaceSummary } from "@uikit/shell-api/contracts";

export const resolveWorkspace = (
  workspaces: readonly IWorkspaceSummary[],
  requestedId?: string | null,
) => {
  if (!workspaces.length) return null;
  if (requestedId) {
    const requested = workspaces.find(
      workspace => workspace.id === requestedId,
    );
    if (requested) return requested;
  }
  return (
    workspaces.find(workspace => workspace.role === "principal") ??
    workspaces[0] ??
    null
  );
};

export const shouldResetWorkspace = (
  currentWorkspaceId: string | null,
  nextWorkspaceId: string | null,
) => currentWorkspaceId !== nextWorkspaceId;
