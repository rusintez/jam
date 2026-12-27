import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IArtifactDetail,
  IArtifactSummary,
  IBoardSummary,
  IThreadRun,
  IWorkspaceSetup,
} from "@uikit/shell-api/contracts";
import { useLocation, useNavigate } from "react-router-dom";
import { SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shell } from "../../shell";
import { capabilitiesForThread } from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { activeRuns } from "../../engine/runs";
import { accountSettingsPath } from "../../engine/routes";
import { BRAND_RETURN_STORAGE_KEY } from "../../engine/setup";
import { useWorkspaceSetup } from "../setup/WorkspaceSetupProvider";
import { ArtifactStudio } from "./ArtifactStudio";
import { BoardStudio } from "./BoardStudio";
import { StudioCloseButton, StudioHeader } from "./StudioHeader";
import type { IStudioSelection } from "./StudioItemMenu";
import {
  useArtifactDetail,
  useThreadArtifacts,
  useThreadBoards,
} from "./useStudioData";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const studioWorkspaceId = (state: ShellState) =>
  state.snapshot?.thread.workspaceId ?? state.home?.workspace.id ?? "";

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
  error,
  onClose,
  children,
}: {
  error?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="shell-studio-fallback">
      <StudioHeader>
        <StudioCloseButton onClose={onClose} />
      </StudioHeader>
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
  boards,
  agentRun,
  error,
  onRefresh,
  onSelectArtifact,
  onSelectBoard,
  onClose,
}: {
  state: ShellState;
  transport: IShellTransport;
  detail: IArtifactDetail;
  artifacts: IArtifactSummary[];
  boards: IBoardSummary[];
  agentRun: IThreadRun | null;
  error?: string;
  onRefresh: () => void;
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
  onClose: () => void;
}) {
  const principal = capabilitiesForThread(
    state.me,
    state.home,
    state.snapshot?.thread,
  ).principal;
  return (
    <ArtifactStudio
      detail={detail}
      artifacts={artifacts}
      boards={boards}
      onSelectArtifact={onSelectArtifact}
      onSelectBoard={onSelectBoard}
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
  boards: IBoardSummary[];
  selectedId: string;
  refreshKey: number | string;
  agentRun: IThreadRun | null;
  error?: string;
  onRefresh: () => void;
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
  onClose: () => void;
}) {
  const detailState = useArtifactDetail(
    props.transport,
    selectedId,
    refreshKey,
  );
  if (!detailState.detail) {
    return (
      <StudioFallback error={props.error} onClose={props.onClose}>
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
): IStudioSelection =>
  items?.some(item => item.id === id) ? { kind, id } : null;

const pickSelection = (
  artifactId: string | null,
  boardId: string | null,
  artifacts: IArtifactSummary[] | null,
  boards: IBoardSummary[] | null,
): IStudioSelection => {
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
  `${state.snapshot?.messages.length ?? 0}:${state.snapshot?.resourceLinks.length ?? 0}:${state.commentsRevision}`;

const stopAgentRun = (transport: IShellTransport, run: IThreadRun | null) => {
  if (run) void transport.cancelRun?.(run.threadId, run.id);
};

const newestActiveRun = (state: ShellState): IThreadRun | null => {
  const runs = state.snapshot?.runs;
  return runs ? (activeRuns(runs).at(-1) ?? null) : null;
};

type IPanelBodyProps = {
  state: ShellState;
  transport: IShellTransport;
  artifacts: IArtifactSummary[] | null;
  boards: IBoardSummary[] | null;
  selection: IStudioSelection;
  refreshKey: number | string;
  agentRun: IThreadRun | null;
  error: string;
  onRefresh: () => void;
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
  onClose: () => void;
};

type IReadyBodyProps = IPanelBodyProps & {
  artifacts: IArtifactSummary[];
  boards: IBoardSummary[];
};

function StudioReadyBody(props: IReadyBodyProps) {
  const { selection, error, onClose } = props;
  if (selection?.kind === "board") {
    const board = props.boards.find(item => item.id === selection.id);
    if (board) {
      return (
        <BoardStudio
          key={board.id}
          state={props.state}
          transport={props.transport}
          board={board}
          boards={props.boards}
          artifacts={props.artifacts}
          agentRun={props.agentRun}
          onSelectBoard={props.onSelectBoard}
          onSelectArtifact={props.onSelectArtifact}
          onClose={onClose}
        />
      );
    }
  }
  if (selection?.kind === "artifact") {
    const artifact = props.artifacts.find(item => item.id === selection.id);
    if (artifact) {
      return (
        <StudioDetail
          key={artifact.id}
          state={props.state}
          transport={props.transport}
          artifacts={props.artifacts}
          boards={props.boards}
          selectedId={artifact.id}
          refreshKey={props.refreshKey}
          agentRun={props.agentRun}
          error={error}
          onRefresh={props.onRefresh}
          onSelectArtifact={props.onSelectArtifact}
          onSelectBoard={props.onSelectBoard}
          onClose={onClose}
        />
      );
    }
  }
  return (
    <StudioFallback error={error} onClose={onClose}>
      <p role="status">Preview unavailable in this thread.</p>
    </StudioFallback>
  );
}

function StudioPanelBody(props: IPanelBodyProps) {
  const { artifacts, boards, error, onClose } = props;
  if (artifacts === null || boards === null) {
    return (
      <StudioFallback error={error} onClose={onClose}>
        <StudioLoading label="Loading Studio…" />
      </StudioFallback>
    );
  }
  if (artifacts.length === 0 && boards.length === 0) {
    return (
      <StudioFallback error={error} onClose={onClose}>
        <StudioEmpty onRefresh={props.onRefresh} />
      </StudioFallback>
    );
  }
  return <StudioReadyBody {...props} artifacts={artifacts} boards={boards} />;
}

type IProjectGuideCheck = { key: string; hasGuide: boolean };

const useProjectGuide = (
  transport: IShellTransport,
  workspaceId: string,
  projectId: string | null,
) => {
  const key = `${workspaceId}:${projectId ?? ""}`;
  const [checked, setChecked] = React.useState<IProjectGuideCheck>({
    key: "",
    hasGuide: false,
  });
  React.useEffect(() => {
    let alive = true;
    if (!workspaceId || !projectId || !transport.getProjectStyleGuide) return;
    void transport
      .getProjectStyleGuide(workspaceId, projectId)
      .then(result => {
        if (alive) setChecked({ key, hasGuide: Boolean(result.styleGuide) });
      })
      .catch(() => {
        if (alive) setChecked({ key, hasGuide: false });
      });
    return () => {
      alive = false;
    };
  }, [key, projectId, transport, workspaceId]);
  return checked.key === key && checked.hasGuide;
};

const canSuggestBrand = (
  principal: boolean,
  summary: IWorkspaceSetup | null,
  projectGuide: boolean,
) => {
  if (!principal || !summary || projectGuide) return false;
  const brand = summary.actions.find(action => action.id === "brand");
  return brand?.status !== "completed";
};

const rememberStudioReturn = (path: string) => {
  try {
    globalThis.sessionStorage?.setItem(BRAND_RETURN_STORAGE_KEY, path);
  } catch {
    // Ignore unavailable storage.
  }
};

function BrandSuggestionBanner({ onSetup }: { onSetup: () => void }) {
  return (
    <div className="shell-studio-brand-suggestion">
      <SparklesIcon size={15} aria-hidden="true" />
      <div>
        <strong>Use your company’s brand</strong>
        <span>
          Add your website to create a brand guide and reusable components for
          Studio.
        </span>
      </div>
      <Button variant="ghost" size="sm" onClick={onSetup}>
        Set up brand
      </Button>
    </div>
  );
}

function StudioBrandSuggestion({
  state,
  transport,
}: {
  state: ShellState;
  transport: IShellTransport;
}) {
  const { summary } = useWorkspaceSetup();
  const location = useLocation();
  const navigate = useNavigate();
  const workspaceId = studioWorkspaceId(state);
  const projectId = state.snapshot?.thread.projectId ?? null;
  const projectGuide = useProjectGuide(transport, workspaceId, projectId);
  const principal = capabilitiesForThread(
    state.me,
    state.home,
    state.snapshot?.thread,
  ).principal;
  if (!canSuggestBrand(principal, summary, projectGuide)) return null;
  const accountId = state.activeAccountId ?? workspaceId;
  const openBrand = () => {
    rememberStudioReturn(`${location.pathname}${location.search}`);
    if (!accountId) return;
    navigate(
      `${accountSettingsPath(accountId)}?section=company-guide&focus=url&from=studio`,
    );
  };
  return <BrandSuggestionBanner onSetup={openBrand} />;
}

type IStudioPanelProps = {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
};

const useStudioPanelModel = (state: ShellState, transport: IShellTransport) => {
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
  return {
    snapshot,
    artifactsState,
    boardsState,
    artifacts,
    boards,
    selection,
  };
};

export function StudioPanel({ state, api, transport }: IStudioPanelProps) {
  const panel = useStudioPanelModel(state, transport);
  if (!panel.snapshot) return null;
  const refresh = () => {
    panel.artifactsState.refresh();
    panel.boardsState.refresh();
  };
  return (
    <div className="shell-studio-panel">
      <StudioBrandSuggestion state={state} transport={transport} />
      <div className="shell-studio-panel-body">
        <StudioPanelBody
          state={state}
          transport={transport}
          artifacts={panel.artifacts}
          boards={panel.boards}
          selection={panel.selection}
          refreshKey={studioRefreshKey(state)}
          agentRun={newestActiveRun(state)}
          error={panel.artifactsState.error || panel.boardsState.error}
          onRefresh={refresh}
          onSelectArtifact={api.selectStudioArtifact}
          onSelectBoard={api.selectStudioBoard}
          onClose={() => api.closeStudio()}
        />
      </div>
    </div>
  );
}
