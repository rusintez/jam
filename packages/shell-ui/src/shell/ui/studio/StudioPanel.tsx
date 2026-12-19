import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import { FileTextIcon, RefreshCwIcon, XIcon } from "lucide-react";
import { shell } from "../../shell";
import { capabilitiesForWorkspace } from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import type { IThreadRun } from "@uikit/shell-api/contracts";
import { activeRuns } from "../../engine/runs";
import { ArtifactStudio } from "./ArtifactStudio";
import { StyleGuideDialog } from "./StyleGuideDialog";
import { useArtifactDetail, useThreadArtifacts } from "./useStudioData";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function StudioHeadTools({
  onRefresh,
  onClose,
  onStyleGuide,
}: {
  onRefresh: () => void;
  onClose: () => void;
  onStyleGuide?: () => void;
}) {
  return (
    <div className="shell-studio-head-tools">
      {onStyleGuide ? (
        <button
          type="button"
          className="shell-studio-tool"
          onClick={onStyleGuide}
          aria-label="Project style guide"
          title="Project style guide (DESIGN.md)"
        >
          <FileTextIcon size={14} aria-hidden="true" />
        </button>
      ) : null}
      <button
        type="button"
        className="shell-studio-tool"
        onClick={onRefresh}
        aria-label="Refresh Studio"
        title="Refresh"
      >
        <RefreshCwIcon size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="shell-studio-tool"
        onClick={onClose}
        aria-label="Close Studio"
        title="Close Studio"
      >
        <XIcon size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

function StudioHeader({
  artifacts,
  selectedId,
  onSelect,
  onRefresh,
  onClose,
  hasProject,
  onStyleGuide,
}: {
  artifacts: readonly IArtifactSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRefresh: () => void;
  onClose: () => void;
  hasProject: boolean;
  onStyleGuide: () => void;
}) {
  return (
    <header className="shell-studio-head">
      <div className="shell-studio-title">
        <p className="shell-eyebrow">Studio</p>
        <h2>Artifacts</h2>
      </div>
      <select
        className="shell-studio-artifact-select"
        aria-label="Choose artifact"
        value={selectedId ?? ""}
        onChange={event => onSelect(event.target.value)}
      >
        {!selectedId && artifacts.length > 0 ? (
          <option value="" disabled>
            Choose artifact
          </option>
        ) : null}
        {artifacts.map(artifact => (
          <option key={artifact.id} value={artifact.id}>
            {artifact.title}
          </option>
        ))}
      </select>
      <StudioHeadTools
        onRefresh={onRefresh}
        onClose={onClose}
        onStyleGuide={hasProject ? onStyleGuide : undefined}
      />
    </header>
  );
}

function StudioEmpty({ onRefresh }: { onRefresh: () => void }) {
  return (
    <div className="shell-studio-empty">
      <p>No artifacts in this thread yet.</p>
      <span>
        Ask Astra to create a website, slide deck or HTML file. Its preview will
        open here.
      </span>
      <button type="button" className="shell-library-back" onClick={onRefresh}>
        Refresh
      </button>
    </div>
  );
}

function StudioLoading({ label }: { label: string }) {
  return (
    <div className="shell-empty-state">
      <span className="shell-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

type IStudioBodyProps = {
  state: ShellState;
  transport: IShellTransport;
  artifacts: IArtifactSummary[] | null;
  selectedId: string | null;
  refreshKey: number | string;
  agentRun: IThreadRun | null;
  onRefresh: () => void;
};

function StudioBody({
  state,
  transport,
  artifacts,
  selectedId,
  refreshKey,
  agentRun,
  onRefresh,
}: IStudioBodyProps) {
  const detailState = useArtifactDetail(transport, selectedId, refreshKey);
  if (artifacts === null) return <StudioLoading label="Loading Studio…" />;
  if (artifacts.length === 0) return <StudioEmpty onRefresh={onRefresh} />;
  if (!selectedId)
    return <p role="status">Preview unavailable in this thread.</p>;
  const detail = detailState.detail;
  if (!detail) {
    return <StudioLoading label="Loading preview…" />;
  }
  const principal = capabilitiesForWorkspace(state.me, state.home).principal;
  return (
    <ArtifactStudio
      key={detail.artifact.currentVersionId}
      detail={detail}
      transport={transport}
      principal={principal}
      meId={state.me?.user.id ?? ""}
      agentRun={agentRun}
      onStopRun={() => stopAgentRun(transport, agentRun)}
      onChanged={updated => {
        onRefresh();
        detailState.refresh(updated);
      }}
    />
  );
}

const pickSelectedId = (
  artifacts: IArtifactSummary[] | null,
  preferred: string | null,
) => {
  const first = artifacts?.[0]?.id ?? null;
  if (!preferred || !artifacts) return first;
  const match = artifacts.find(item => item.id === preferred);
  return match?.id ?? null;
};

const studioThreadId = (state: ShellState) => state.snapshot?.thread.id ?? "";

const studioRefreshKey = (state: ShellState) =>
  `${state.snapshot?.messages.length ?? 0}:${state.commentsRevision}:${state.studioArtifactId ?? ""}`;

const stopAgentRun = (transport: IShellTransport, run: IThreadRun | null) => {
  if (run) void transport.cancelRun?.(run.threadId, run.id);
};

const newestActiveRun = (state: ShellState): IThreadRun | null => {
  const runs = state.snapshot?.runs;
  return runs ? (activeRuns(runs).at(-1) ?? null) : null;
};

const styleGuideTarget = (state: ShellState) => {
  const projectId = state.snapshot?.thread.projectId;
  const workspaceId = state.home?.workspace.id;
  if (!projectId || !workspaceId) return null;
  const project = state.home?.projects.find(item => item.id === projectId);
  return {
    projectId,
    workspaceId,
    projectName: project?.name ?? "this project",
    canEdit: capabilitiesForWorkspace(state.me, state.home).principal,
  };
};

function StyleGuideModal({
  open,
  onClose,
  state,
  transport,
}: {
  open: boolean;
  onClose: () => void;
  state: ShellState;
  transport: IShellTransport;
}) {
  if (!open) return null;
  const target = styleGuideTarget(state);
  if (!target) return null;
  return (
    <StyleGuideDialog
      transport={transport}
      workspaceId={target.workspaceId}
      projectId={target.projectId}
      projectName={target.projectName}
      canEdit={target.canEdit}
      onClose={onClose}
    />
  );
}

type IStudioPanelProps = {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
};

export function StudioPanel({ state, api, transport }: IStudioPanelProps) {
  const snapshot = state.snapshot;
  const refreshKey = studioRefreshKey(state);
  const [styleOpen, setStyleOpen] = React.useState(false);
  const artifactsState = useThreadArtifacts(
    transport,
    studioThreadId(state),
    refreshKey,
  );
  const selectedId = pickSelectedId(
    artifactsState.artifacts,
    state.studioArtifactId,
  );
  const agentRun = newestActiveRun(state);
  if (!snapshot) return null;
  return (
    <div className="shell-studio-panel">
      <StudioHeader
        artifacts={artifactsState.artifacts ?? []}
        selectedId={selectedId}
        onSelect={id => api.selectStudioArtifact(id)}
        onRefresh={artifactsState.refresh}
        onClose={() => api.closeStudio()}
        hasProject={Boolean(snapshot.thread.projectId)}
        onStyleGuide={() => setStyleOpen(true)}
      />
      {artifactsState.error ? (
        <p className="shell-form-error" role="alert">
          {artifactsState.error}
        </p>
      ) : null}
      <StudioBody
        key={selectedId}
        state={state}
        transport={transport}
        artifacts={artifactsState.artifacts}
        selectedId={selectedId}
        refreshKey={refreshKey}
        agentRun={agentRun}
        onRefresh={artifactsState.refresh}
      />
      <StyleGuideModal
        open={styleOpen}
        onClose={() => setStyleOpen(false)}
        state={state}
        transport={transport}
      />
    </div>
  );
}
