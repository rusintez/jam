import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import type {
  IProjectStyleGuide,
  IThreadStyleGuideResponse,
} from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import { capabilitiesForThread } from "../../engine/permissions";
import { styleGuideSummary } from "../../engine/onboarding-guide";
import { MarkdownText } from "../../thread/markdown";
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
      canEdit={
        capabilitiesForThread(state.me, state.home, snapshot.thread).principal
      }
      onClose={onClose}
    />
  );
}

export function ContextStyleGuide({
  threadId,
  transport,
}: {
  threadId: string;
  transport: IShellTransport;
}) {
  const [loaded, setLoaded] = React.useState<{
    threadId: string;
    response: IThreadStyleGuideResponse;
  } | null>(null);
  React.useEffect(() => {
    let alive = true;
    if (!transport.getThreadStyleGuide) return;
    void transport
      .getThreadStyleGuide(threadId)
      .then(response => {
        if (alive) setLoaded({ threadId, response });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [threadId, transport]);
  const response = loaded?.threadId === threadId ? loaded.response : null;
  if (!response) return null;
  const summary = styleGuideSummary(response);
  return (
    <section className="shell-context-section">
      <div className="shell-context-section-head">
        <h3>Style guide</h3>
        <span>{summary.label}</span>
      </div>
      {response.guide ? (
        <details className="shell-context-guide">
          <summary>{summary.name}</summary>
          <MarkdownText markdown={response.guide.content} />
        </details>
      ) : (
        <p className="shell-context-note">
          No guide applies to this thread. Add a company guide in Account
          settings or a project guide in Library.
        </p>
      )}
    </section>
  );
}
