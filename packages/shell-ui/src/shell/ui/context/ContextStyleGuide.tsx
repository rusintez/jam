import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import type { IProjectStyleGuide } from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import { capabilitiesForAccount } from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { StyleGuideDialog } from "../style-guide/StyleGuideDialog";

type ShellState = StateOf<typeof shell, "root">;

export const useThreadStyleGuide = (
  transport: IShellTransport,
  workspaceId: string,
  projectId: string | null,
  revision: string,
): IProjectStyleGuide | null => {
  const [loaded, setLoaded] = React.useState<{
    key: string;
    guide: IProjectStyleGuide | null;
  } | null>(null);
  const key = `${workspaceId}:${projectId ?? ""}:${revision}`;
  React.useEffect(() => {
    if (!workspaceId || !projectId) return;
    const getStyleGuide = transport.getProjectStyleGuide;
    if (!getStyleGuide) return;
    let alive = true;
    void getStyleGuide(workspaceId, projectId).then(
      next => {
        if (alive) setLoaded({ key, guide: next.styleGuide });
      },
      () => {
        if (alive) setLoaded({ key, guide: null });
      },
    );
    return () => {
      alive = false;
    };
  }, [key, projectId, transport, workspaceId]);
  return loaded && loaded.key === key ? loaded.guide : null;
};

export function ContextStyleGuideDialog({
  open,
  state,
  transport,
  snapshot,
  onClose,
}: {
  open: boolean;
  state: ShellState;
  transport: IShellTransport;
  snapshot: NonNullable<ShellState["snapshot"]>;
  onClose: () => void;
}) {
  if (!open || !snapshot.thread.projectId) return null;
  const project = state.home?.projects.find(
    item => item.id === snapshot.thread.projectId,
  );
  if (!project) return null;
  return (
    <StyleGuideDialog
      key={project.id}
      transport={transport}
      workspaceId={snapshot.thread.workspaceId}
      projectId={project.id}
      projectName={project.name}
      canEdit={capabilitiesForAccount(state.me, state.home).principal}
      onClose={onClose}
    />
  );
}
