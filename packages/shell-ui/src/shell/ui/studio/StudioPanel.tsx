import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IArtifactSummary, IThreadRun } from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import { capabilitiesForAccount } from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { activeRuns } from "../../engine/runs";
import { ArtifactStudio } from "./ArtifactStudio";
import { StudioArtifactMenu } from "./StudioArtifactMenu";
import { StudioHeader } from "./StudioHeader";
import { useArtifactDetail, useThreadArtifacts } from "./useStudioData";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function StudioEmpty({ onRefresh }: { onRefresh: () => void }) {
  return (
    <div className="shell-studio-empty">
      <p>No artifacts in this thread yet.</p>
      <span>
        Ask Breezy to create a website, slide deck or HTML file. Its preview
        will open here.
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

function StudioFallback({
  onClose,
  error,
  artifacts,
  selectedId,
  onSelectArtifact,
  children,
}: {
  onClose: () => void;
  error?: string;
  artifacts?: readonly IArtifactSummary[] | null;
  selectedId?: string | null;
  onSelectArtifact?: (artifactId: string) => void;
  children: React.ReactNode;
}) {
  return (
    <>
      <StudioHeader onClose={onClose}>
        {artifacts && onSelectArtifact ? (
          <StudioArtifactMenu
            artifacts={artifacts}
            selectedId={selectedId ?? null}
            onSelect={onSelectArtifact}
          />
        ) : null}
      </StudioHeader>
      {error ? (
        <p className="shell-form-error shell-studio-error" role="alert">
          {error}
        </p>
      ) : null}
      {children}
    </>
  );
}

type IStudioDetailProps = {
  state: ShellState;
  transport: IShellTransport;
  artifacts: IArtifactSummary[];
  selectedId: string;
  refreshKey: number | string;
  agentRun: IThreadRun | null;
  error?: string;
  onRefresh: () => void;
  onSelectArtifact: (artifactId: string) => void;
  onClose: () => void;
};

function StudioDetail({
  state,
  transport,
  artifacts,
  selectedId,
  refreshKey,
  agentRun,
  error,
  onRefresh,
  onSelectArtifact,
  onClose,
}: IStudioDetailProps) {
  const detailState = useArtifactDetail(transport, selectedId, refreshKey);
  const detail = detailState.detail;
  if (!detail) {
    return (
      <StudioFallback
        onClose={onClose}
        error={error}
        artifacts={artifacts}
        selectedId={selectedId}
        onSelectArtifact={onSelectArtifact}
      >
        <StudioLoading label="Loading preview…" />
      </StudioFallback>
    );
  }
  const principal = capabilitiesForAccount(state.me, state.home).principal;
  return (
    <ArtifactStudio
      key={detail.artifact.currentVersionId}
      detail={detail}
      artifacts={artifacts}
      onSelectArtifact={onSelectArtifact}
      transport={transport}
      principal={principal}
      meId={state.me?.user.id ?? ""}
      agentRun={agentRun}
      error={error}
      onClose={onClose}
      onStopRun={() => stopAgentRun(transport, agentRun)}
      onChanged={updated => {
        onRefresh();
        detailState.refresh(updated);
      }}
    />
  );
}

type IStudioBodyProps = {
  state: ShellState;
  transport: IShellTransport;
  artifacts: IArtifactSummary[] | null;
  selectedId: string | null;
  refreshKey: number | string;
  agentRun: IThreadRun | null;
  error?: string;
  onRefresh: () => void;
  onSelectArtifact: (artifactId: string) => void;
  onClose: () => void;
};

function StudioMissingSelection({
  onClose,
  error,
  artifacts,
  onSelectArtifact,
}: Pick<
  IStudioBodyProps,
  "onClose" | "error" | "artifacts" | "onSelectArtifact"
>) {
  return (
    <StudioFallback
      onClose={onClose}
      error={error}
      artifacts={artifacts}
      selectedId={null}
      onSelectArtifact={onSelectArtifact}
    >
      <p role="status">Preview unavailable in this thread.</p>
    </StudioFallback>
  );
}

function StudioReadyBody(
  props: IStudioBodyProps & { artifacts: IArtifactSummary[] },
) {
  const { artifacts, selectedId, error, onClose, onSelectArtifact } = props;
  if (!selectedId) {
    return (
      <StudioMissingSelection
        onClose={onClose}
        error={error}
        artifacts={artifacts}
        onSelectArtifact={onSelectArtifact}
      />
    );
  }
  return (
    <StudioDetail
      state={props.state}
      transport={props.transport}
      artifacts={artifacts}
      selectedId={selectedId}
      refreshKey={props.refreshKey}
      agentRun={props.agentRun}
      error={error}
      onRefresh={props.onRefresh}
      onSelectArtifact={onSelectArtifact}
      onClose={onClose}
    />
  );
}

function StudioBody(props: IStudioBodyProps) {
  const { artifacts, error, onClose, onRefresh } = props;
  if (artifacts === null) {
    return (
      <StudioFallback onClose={onClose} error={error}>
        <StudioLoading label="Loading Studio…" />
      </StudioFallback>
    );
  }
  if (artifacts.length === 0) {
    return (
      <StudioFallback onClose={onClose} error={error}>
        <StudioEmpty onRefresh={onRefresh} />
      </StudioFallback>
    );
  }
  return <StudioReadyBody {...props} artifacts={artifacts} />;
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

type IStudioPanelProps = {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
};

export function StudioPanel({ state, api, transport }: IStudioPanelProps) {
  const snapshot = state.snapshot;
  const refreshKey = studioRefreshKey(state);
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
      <StudioBody
        key={selectedId}
        state={state}
        transport={transport}
        artifacts={artifactsState.artifacts}
        selectedId={selectedId}
        refreshKey={refreshKey}
        agentRun={agentRun}
        error={artifactsState.error}
        onRefresh={artifactsState.refresh}
        onSelectArtifact={artifactId =>
          api.openArtifact(snapshot.thread.id, artifactId)
        }
        onClose={() => api.closeStudio()}
      />
    </div>
  );
}
