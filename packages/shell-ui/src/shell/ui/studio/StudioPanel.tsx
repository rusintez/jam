import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IArtifactDetail,
  IArtifactSummary,
  IBoardSummary,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import { capabilitiesForAccount } from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { activeRuns } from "../../engine/runs";
import { ArtifactStudio } from "./ArtifactStudio";
import { BoardStudio } from "./BoardStudio";
import { StudioHeader } from "./StudioHeader";
import { StudioTabs, type IStudioTabSelection } from "./StudioTabs";
import {
  useArtifactDetail,
  useThreadArtifacts,
  useThreadBoards,
} from "./useStudioData";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function StudioEmpty({ onRefresh }: { onRefresh: () => void }) {
  return (
    <div className="shell-studio-empty">
      <p>No artifacts or boards in this thread yet.</p>
      <span>
        Ask Breezy to create a website, slide deck, HTML file or board. Its
        preview will open here.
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
  children,
}: {
  onClose: () => void;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="shell-studio-fallback">
      <StudioHeader onClose={onClose} />
      {error ? (
        <p className="shell-form-error shell-studio-error" role="alert">
          {error}
        </p>
      ) : null}
      {children}
    </div>
  );
}

function ArtifactStudioReady({
  state,
  transport,
  detail,
  artifacts,
  agentRun,
  error,
  onRefresh,
  onSelectArtifact,
  onClose,
}: {
  state: ShellState;
  transport: IShellTransport;
  detail: IArtifactDetail;
  artifacts: IArtifactSummary[];
  agentRun: IThreadRun | null;
  error?: string;
  onRefresh: () => void;
  onSelectArtifact: (artifactId: string) => void;
  onClose: () => void;
}) {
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
      onChanged={onRefresh}
    />
  );
}

function StudioDetail({
  selectedId,
  refreshKey,
  ...props
}: {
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
}) {
  const detailState = useArtifactDetail(
    props.transport,
    selectedId,
    refreshKey,
  );
  if (!detailState.detail) {
    return (
      <StudioFallback onClose={props.onClose} error={props.error}>
        <StudioLoading label="Loading preview…" />
      </StudioFallback>
    );
  }
  return (
    <ArtifactStudioReady
      {...props}
      detail={detailState.detail}
      onRefresh={() => {
        props.onRefresh();
        detailState.refresh();
      }}
    />
  );
}

const selectionIf = (
  kind: "artifact" | "board",
  id: string,
  items: readonly { id: string }[] | null,
): IStudioTabSelection =>
  items?.some(item => item.id === id) ? { kind, id } : null;

const pickSelection = (
  artifactId: string | null,
  boardId: string | null,
  artifacts: IArtifactSummary[] | null,
  boards: IBoardSummary[] | null,
): IStudioTabSelection => {
  if (boardId) return selectionIf("board", boardId, boards);
  if (artifactId) return selectionIf("artifact", artifactId, artifacts);
  if (artifacts?.length) {
    return { kind: "artifact", id: artifacts[0]!.id };
  }
  if (boards?.length) return { kind: "board", id: boards[0]!.id };
  return null;
};

const studioThreadId = (state: ShellState) => state.snapshot?.thread.id ?? "";

const studioRefreshKey = (state: ShellState) =>
  `${state.snapshot?.messages.length ?? 0}:${state.snapshot?.resourceLinks.length ?? 0}:${state.commentsRevision}:${state.studioArtifactId ?? ""}:${state.studioBoardId ?? ""}`;

const stopAgentRun = (transport: IShellTransport, run: IThreadRun | null) => {
  if (run) void transport.cancelRun?.(run.threadId, run.id);
};

const newestActiveRun = (state: ShellState): IThreadRun | null => {
  const runs = state.snapshot?.runs;
  return runs ? (activeRuns(runs).at(-1) ?? null) : null;
};

type IPanelBodyProps = {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  threadId: string;
  artifacts: IArtifactSummary[] | null;
  boards: IBoardSummary[] | null;
  selection: IStudioTabSelection;
  refreshKey: number | string;
  agentRun: IThreadRun | null;
  error: string;
  onRefresh: () => void;
  onClose: () => void;
};

type IReadyBodyProps = Omit<IPanelBodyProps, "artifacts" | "boards"> & {
  artifacts: IArtifactSummary[];
  boards: IBoardSummary[];
};

function StudioReadyBody(props: IReadyBodyProps) {
  const { artifacts, boards, selection, api, threadId, error } = props;
  if (selection?.kind === "board") {
    const board = boards.find(item => item.id === selection.id);
    if (board) {
      return (
        <BoardStudio
          key={board.id}
          state={props.state}
          transport={props.transport}
          board={board}
          onClose={props.onClose}
        />
      );
    }
  }
  if (selection?.kind === "artifact") {
    return (
      <StudioDetail
        key={selection.id}
        state={props.state}
        transport={props.transport}
        artifacts={artifacts}
        selectedId={selection.id}
        refreshKey={props.refreshKey}
        agentRun={props.agentRun}
        error={error}
        onRefresh={props.onRefresh}
        onSelectArtifact={artifactId => api.openArtifact(threadId, artifactId)}
        onClose={props.onClose}
      />
    );
  }
  return (
    <StudioFallback onClose={props.onClose} error={error}>
      <p role="status">Preview unavailable in this thread.</p>
    </StudioFallback>
  );
}

function StudioPanelBody(props: IPanelBodyProps) {
  const { artifacts, boards, error } = props;
  if (artifacts === null || boards === null) {
    return (
      <StudioFallback onClose={props.onClose} error={error}>
        <StudioLoading label="Loading Studio…" />
      </StudioFallback>
    );
  }
  if (artifacts.length === 0 && boards.length === 0) {
    return (
      <StudioFallback onClose={props.onClose} error={error}>
        <StudioEmpty onRefresh={props.onRefresh} />
      </StudioFallback>
    );
  }
  return <StudioReadyBody {...props} artifacts={artifacts} boards={boards} />;
}

function StudioPanelTabs({
  state,
  api,
  artifacts,
  boards,
  selection,
}: {
  state: ShellState;
  api: ShellApi;
  artifacts: IArtifactSummary[] | null;
  boards: IBoardSummary[] | null;
  selection: IStudioTabSelection;
}) {
  if (!artifacts || !boards) return null;
  return (
    <StudioTabs
      artifacts={artifacts}
      boards={boards}
      selection={selection}
      onSelectArtifact={artifactId => {
        const threadId = state.snapshot?.thread.id;
        if (threadId) api.openArtifact(threadId, artifactId);
      }}
      onSelectBoard={boardId => {
        const threadId = state.snapshot?.thread.id;
        if (threadId) api.openBoard(threadId, boardId);
      }}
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
  const threadId = studioThreadId(state);
  const refreshKey = studioRefreshKey(state);
  const artifactsState = useThreadArtifacts(transport, threadId, refreshKey);
  const boardsState = useThreadBoards(transport, threadId, refreshKey);
  const artifacts = artifactsState.artifacts;
  const boards = boardsState.boards;
  const selection = pickSelection(
    state.studioArtifactId,
    state.studioBoardId,
    artifacts,
    boards,
  );
  const agentRun = newestActiveRun(state);
  if (!snapshot) return null;
  const refresh = () => {
    artifactsState.refresh();
    boardsState.refresh();
  };
  return (
    <div className="shell-studio-panel">
      <StudioPanelTabs
        state={state}
        api={api}
        artifacts={artifacts}
        boards={boards}
        selection={selection}
      />
      <div className="shell-studio-panel-body">
        <StudioPanelBody
          state={state}
          api={api}
          transport={transport}
          threadId={snapshot.thread.id}
          artifacts={artifacts}
          boards={boards}
          selection={selection}
          refreshKey={refreshKey}
          agentRun={agentRun}
          error={artifactsState.error || boardsState.error}
          onRefresh={refresh}
          onClose={() => api.closeStudio()}
        />
      </div>
    </div>
  );
}
