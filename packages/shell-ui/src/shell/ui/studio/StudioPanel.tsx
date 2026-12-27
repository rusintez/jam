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
import { StudioHeader } from "./StudioHeader";
import { StudioTabs, type IStudioTabSelection } from "./StudioTabs";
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
  children,
}: {
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="shell-studio-fallback">
      <StudioHeader />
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
}: {
  state: ShellState;
  transport: IShellTransport;
  detail: IArtifactDetail;
  artifacts: IArtifactSummary[];
  agentRun: IThreadRun | null;
  error?: string;
  onRefresh: () => void;
  onSelectArtifact: (artifactId: string) => void;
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
      onSelectArtifact={onSelectArtifact}
      transport={transport}
      principal={principal}
      meId={state.me?.user.id ?? ""}
      agentRun={agentRun}
      error={error}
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
}) {
  const detailState = useArtifactDetail(
    props.transport,
    selectedId,
    refreshKey,
  );
  if (!detailState.detail) {
    return (
      <StudioFallback error={props.error}>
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
  `${state.snapshot?.messages.length ?? 0}:${state.snapshot?.resourceLinks.length ?? 0}:${state.commentsRevision}`;

const studioTabKey = (kind: "artifact" | "board", id: string) =>
  `${kind}:${id}`;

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
  visibleArtifacts: IArtifactSummary[] | null;
  visibleBoards: IBoardSummary[] | null;
  mountedTabs: ReadonlySet<string>;
  selection: IStudioTabSelection;
  refreshKey: number | string;
  agentRun: IThreadRun | null;
  error: string;
  onRefresh: () => void;
  onSelectArtifact: (artifactId: string) => void;
};

type IReadyBodyProps = Omit<
  IPanelBodyProps,
  "artifacts" | "boards" | "visibleArtifacts" | "visibleBoards"
> & {
  artifacts: IArtifactSummary[];
  boards: IBoardSummary[];
  visibleArtifacts: IArtifactSummary[];
  visibleBoards: IBoardSummary[];
};

function StudioBoardPane({
  props,
  board,
  hidden,
}: {
  props: IReadyBodyProps;
  board: IBoardSummary;
  hidden: boolean;
}) {
  return (
    <div className="shell-studio-pane" hidden={hidden}>
      <BoardStudio
        state={props.state}
        transport={props.transport}
        board={board}
        agentRun={props.agentRun}
      />
    </div>
  );
}

function StudioArtifactPane({
  props,
  artifact,
  hidden,
}: {
  props: IReadyBodyProps;
  artifact: IArtifactSummary;
  hidden: boolean;
}) {
  return (
    <div className="shell-studio-pane" hidden={hidden}>
      <StudioDetail
        state={props.state}
        transport={props.transport}
        artifacts={props.artifacts}
        selectedId={artifact.id}
        refreshKey={props.refreshKey}
        agentRun={props.agentRun}
        error={props.error}
        onRefresh={props.onRefresh}
        onSelectArtifact={props.onSelectArtifact}
      />
    </div>
  );
}

function StudioReadyBody(props: IReadyBodyProps) {
  const { selection, error } = props;
  const selectedKey = selection
    ? studioTabKey(selection.kind, selection.id)
    : null;
  const boardPanes = props.visibleBoards.map(board => {
    const key = studioTabKey("board", board.id);
    if (!props.mountedTabs.has(key)) return null;
    return (
      <StudioBoardPane
        key={key}
        props={props}
        board={board}
        hidden={key !== selectedKey}
      />
    );
  });
  const artifactPanes = props.visibleArtifacts.map(artifact => {
    const key = studioTabKey("artifact", artifact.id);
    if (!props.mountedTabs.has(key)) return null;
    return (
      <StudioArtifactPane
        key={key}
        props={props}
        artifact={artifact}
        hidden={key !== selectedKey}
      />
    );
  });
  if (!boardPanes.some(Boolean) && !artifactPanes.some(Boolean)) {
    return (
      <StudioFallback error={error}>
        <p role="status">Preview unavailable in this thread.</p>
      </StudioFallback>
    );
  }
  return (
    <>
      {boardPanes}
      {artifactPanes}
    </>
  );
}

function StudioPanelBody(props: IPanelBodyProps) {
  const { artifacts, boards, error } = props;
  if (artifacts === null || boards === null) {
    return (
      <StudioFallback error={error}>
        <StudioLoading label="Loading Studio…" />
      </StudioFallback>
    );
  }
  if (artifacts.length === 0 && boards.length === 0) {
    return (
      <StudioFallback error={error}>
        <StudioEmpty onRefresh={props.onRefresh} />
      </StudioFallback>
    );
  }
  return (
    <StudioReadyBody
      {...props}
      artifacts={artifacts}
      boards={boards}
      visibleArtifacts={props.visibleArtifacts ?? artifacts}
      visibleBoards={props.visibleBoards ?? boards}
    />
  );
}

function StudioPanelTabs({
  artifacts,
  boards,
  selection,
  onSelectArtifact,
  onSelectBoard,
  onCloseTab,
  onRenameBoard,
}: {
  artifacts: IArtifactSummary[] | null;
  boards: IBoardSummary[] | null;
  selection: IStudioTabSelection;
  onSelectArtifact: (artifactId: string) => void;
  onSelectBoard: (boardId: string) => void;
  onCloseTab: (selection: IStudioTabSelection) => void;
  onRenameBoard: (boardId: string, title: string) => Promise<void>;
}) {
  if (!artifacts || !boards) return null;
  return (
    <StudioTabs
      artifacts={artifacts}
      boards={boards}
      selection={selection}
      onSelectArtifact={onSelectArtifact}
      onSelectBoard={onSelectBoard}
      onCloseTab={onCloseTab}
      onRenameBoard={onRenameBoard}
    />
  );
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

const studioTabOrder = (
  boards: IBoardSummary[] | null,
  artifacts: IArtifactSummary[] | null,
): IStudioTabSelection[] => [
  ...(boards ?? []).map(board => ({
    kind: "board" as const,
    id: board.id,
  })),
  ...(artifacts ?? []).map(artifact => ({
    kind: "artifact" as const,
    id: artifact.id,
  })),
];

const setStudioTabClosed = (
  setClosedTabs: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>,
  key: string,
  closed: boolean,
) => {
  setClosedTabs(current => {
    if (current.has(key) === closed) return current;
    const next = new Set(current);
    if (closed) next.add(key);
    else next.delete(key);
    return next;
  });
};

const useStudioTabActions = ({
  visibleBoards,
  visibleArtifacts,
  selection,
  api,
  setClosedTabs,
}: {
  visibleBoards: IBoardSummary[] | null;
  visibleArtifacts: IArtifactSummary[] | null;
  selection: IStudioTabSelection;
  api: ShellApi;
  setClosedTabs: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>;
}) => {
  const openArtifact = (artifactId: string) => {
    setStudioTabClosed(setClosedTabs, `artifact:${artifactId}`, false);
    api.selectStudioArtifact(artifactId);
  };
  const openBoard = (boardId: string) => {
    setStudioTabClosed(setClosedTabs, `board:${boardId}`, false);
    api.selectStudioBoard(boardId);
  };
  const closeTab = (tab: IStudioTabSelection) => {
    if (!tab) return;
    const key = `${tab.kind}:${tab.id}`;
    const ordered = studioTabOrder(visibleBoards, visibleArtifacts);
    const index = ordered.findIndex(
      item => item?.kind === tab.kind && item.id === tab.id,
    );
    const remaining = ordered.filter(
      item => !(item?.kind === tab.kind && item?.id === tab.id),
    );
    if (remaining.length === 0) {
      api.closeStudio();
      return;
    }
    setStudioTabClosed(setClosedTabs, key, true);
    const selectedKey = selection
      ? studioTabKey(selection.kind, selection.id)
      : null;
    if (selectedKey === key) {
      const next = remaining[Math.min(index, remaining.length - 1)]!;
      if (next.kind === "board") api.selectStudioBoard(next.id);
      else api.selectStudioArtifact(next.id);
    }
  };
  return { openArtifact, openBoard, closeTab };
};

const useBoardRename = (
  transport: IShellTransport,
  refreshBoards: () => void,
) =>
  React.useCallback(
    async (boardId: string, title: string) => {
      if (!transport.renameBoard) return;
      await transport.renameBoard(boardId, { title });
      refreshBoards();
    },
    [refreshBoards, transport],
  );

const useStudioPanelModel = (
  state: ShellState,
  api: ShellApi,
  transport: IShellTransport,
) => {
  const snapshot = state.snapshot;
  const threadId = studioThreadId(state);
  const refreshKey = studioRefreshKey(state);
  const artifactsState = useThreadArtifacts(transport, threadId, refreshKey);
  const boardsState = useThreadBoards(transport, threadId, refreshKey);
  const artifacts = artifactsState.artifacts;
  const boards = boardsState.boards;
  const [closedTabs, setClosedTabs] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const visibleArtifacts =
    artifacts?.filter(item => !closedTabs.has(`artifact:${item.id}`)) ?? null;
  const visibleBoards =
    boards?.filter(item => !closedTabs.has(`board:${item.id}`)) ?? null;
  const selection = pickSelection(
    state.studioArtifactId,
    state.studioBoardId,
    visibleArtifacts,
    visibleBoards,
  );
  const tabs = useStudioTabActions({
    visibleBoards,
    visibleArtifacts,
    selection,
    api,
    setClosedTabs,
  });
  const renameBoard = useBoardRename(transport, boardsState.refresh);
  return {
    snapshot,
    artifactsState,
    boardsState,
    artifacts,
    boards,
    visibleArtifacts,
    visibleBoards,
    selection,
    tabs,
    renameBoard,
  };
};

export function StudioPanel({ state, api, transport }: IStudioPanelProps) {
  const panel = useStudioPanelModel(state, api, transport);
  const selectedKey = panel.selection
    ? studioTabKey(panel.selection.kind, panel.selection.id)
    : null;
  const [mountedTabs, setMountedTabs] = React.useState<ReadonlySet<string>>(
    () => new Set(selectedKey ? [selectedKey] : []),
  );
  if (selectedKey && !mountedTabs.has(selectedKey)) {
    setMountedTabs(new Set(mountedTabs).add(selectedKey));
  }
  if (!panel.snapshot) return null;
  const { selection, tabs } = panel;
  return (
    <div className="shell-studio-panel">
      <StudioBrandSuggestion state={state} transport={transport} />
      <StudioPanelTabs
        artifacts={panel.visibleArtifacts}
        boards={panel.visibleBoards}
        selection={selection}
        onSelectArtifact={tabs.openArtifact}
        onSelectBoard={tabs.openBoard}
        onCloseTab={tabs.closeTab}
        onRenameBoard={panel.renameBoard}
      />
      <div className="shell-studio-panel-body">
        <StudioPanelBody
          state={state}
          transport={transport}
          artifacts={panel.artifacts}
          boards={panel.boards}
          visibleArtifacts={panel.visibleArtifacts}
          visibleBoards={panel.visibleBoards}
          mountedTabs={mountedTabs}
          selection={selection}
          refreshKey={studioRefreshKey(state)}
          agentRun={newestActiveRun(state)}
          error={panel.artifactsState.error || panel.boardsState.error}
          onRefresh={() => {
            panel.artifactsState.refresh();
            panel.boardsState.refresh();
          }}
          onSelectArtifact={tabs.openArtifact}
        />
      </div>
    </div>
  );
}
