import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import { RefreshCwIcon, XIcon } from "lucide-react";
import { shell } from "../../shell";
import { capabilitiesForWorkspace } from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { ArtifactStudio } from "./ArtifactStudio";
import { useArtifactDetail, useThreadArtifacts } from "./useStudioData";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function StudioHeadTools({
  onRefresh,
  onClose,
}: {
  onRefresh: () => void;
  onClose: () => void;
}) {
  return (
    <div className="shell-studio-head-tools">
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
}: {
  artifacts: readonly IArtifactSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRefresh: () => void;
  onClose: () => void;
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
        {artifacts.map(artifact => (
          <option key={artifact.id} value={artifact.id}>
            {artifact.title}
          </option>
        ))}
      </select>
      <StudioHeadTools onRefresh={onRefresh} onClose={onClose} />
    </header>
  );
}

function StudioEmpty({ onRefresh }: { onRefresh: () => void }) {
  return (
    <div className="shell-studio-empty">
      <p>No artifacts in this thread yet.</p>
      <span>
        Ask Astra to build a website or preview. It will create files under
        /workspace/site and call publish_artifact to publish a live version.
      </span>
      <button type="button" className="shell-library-back" onClick={onRefresh}>
        Refresh
      </button>
    </div>
  );
}

function StudioBody({
  state,
  transport,
  artifacts,
  selectedId,
  refreshKey,
  onRefresh,
}: {
  state: ShellState;
  transport: IShellTransport;
  artifacts: IArtifactSummary[] | null;
  selectedId: string | null;
  refreshKey: number;
  onRefresh: () => void;
}) {
  const detailState = useArtifactDetail(transport, selectedId, refreshKey);
  if (artifacts === null) {
    return (
      <div className="shell-empty-state">
        <span className="shell-spinner" aria-hidden="true" />
        <p>Loading Studio…</p>
      </div>
    );
  }
  if (artifacts.length === 0) return <StudioEmpty onRefresh={onRefresh} />;
  const detail = detailState.detail;
  if (!detail || detail.artifact.id !== selectedId) {
    return (
      <div className="shell-empty-state">
        <span className="shell-spinner" aria-hidden="true" />
        <p>Loading preview…</p>
      </div>
    );
  }
  const principal = capabilitiesForWorkspace(state.me, state.home).principal;
  return (
    <ArtifactStudio
      key={`${detail.artifact.id}:${detail.artifact.currentVersionId ?? "none"}`}
      detail={detail}
      transport={transport}
      principal={principal}
      meId={state.me?.user.id ?? ""}
      onChanged={() => {
        onRefresh();
        detailState.refresh();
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
  return match ? match.id : first;
};

export function StudioPanel({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  const snapshot = state.snapshot;
  const threadId = snapshot?.thread.id ?? "";
  const messageCount = snapshot?.messages.length ?? 0;
  const artifactsState = useThreadArtifacts(transport, threadId, messageCount);
  const selectedId = pickSelectedId(
    artifactsState.artifacts,
    state.studioArtifactId,
  );
  if (!snapshot) return null;
  return (
    <div className="shell-studio-panel">
      <StudioHeader
        artifacts={artifactsState.artifacts ?? []}
        selectedId={selectedId}
        onSelect={id => api.selectStudioArtifact(id)}
        onRefresh={artifactsState.refresh}
        onClose={() => api.closeStudio()}
      />
      {artifactsState.error ? (
        <p className="shell-form-error" role="alert">
          {artifactsState.error}
        </p>
      ) : null}
      <StudioBody
        state={state}
        transport={transport}
        artifacts={artifactsState.artifacts}
        selectedId={selectedId}
        refreshKey={messageCount}
        onRefresh={artifactsState.refresh}
      />
    </div>
  );
}
