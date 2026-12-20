import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Input } from "@/components/ui/input";
import type {
  IArtifactSummary,
  IBoardSummary,
} from "@uikit/shell-api/contracts";
import { SearchIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { shell } from "../shell";
import { filterDriveArtifacts, filterDriveBoards } from "../engine/drive";
import type { IShellTransport } from "../transport/types";
import { ArtifactCard } from "./drive/ArtifactCard";
import { BoardCard } from "./drive/BoardCard";
import { DriveDialogs } from "./drive/DriveDialogs";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const KINDS = [
  { value: "all", label: "All" },
  { value: "site", label: "Sites" },
  { value: "deck", label: "Decks" },
  { value: "doc", label: "Docs" },
  { value: "design", label: "Designs" },
  { value: "board", label: "Boards" },
  { value: "file", label: "Files" },
  { value: "other", label: "Other" },
] as const;

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

const useDriveArtifacts = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const [artifacts, setArtifacts] = React.useState<IArtifactSummary[] | null>(
    null,
  );
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    if (!workspaceId || !transport.listWorkspaceArtifacts) return;
    transport
      .listWorkspaceArtifacts(workspaceId)
      .then(next => {
        setArtifacts(next.artifacts);
        setError("");
      })
      .catch(nextError => setError(errorText(nextError)));
  }, [transport, workspaceId]);
  React.useEffect(() => {
    load();
  }, [load]);
  return { artifacts, error, load };
};

const useDriveBoards = (
  transport: IShellTransport,
  workspaceId: string | undefined,
) => {
  const [boards, setBoards] = React.useState<IBoardSummary[] | null>(null);
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    if (!workspaceId || !transport.listWorkspaceBoards) return;
    transport
      .listWorkspaceBoards(workspaceId)
      .then(next => {
        setBoards(next.boards);
        setError("");
      })
      .catch(nextError => setError(errorText(nextError)));
  }, [transport, workspaceId]);
  React.useEffect(() => load(), [load]);
  return { boards, error, load };
};

function DriveControls({
  query,
  kind,
  onQuery,
  onKind,
}: {
  query: string;
  kind: string;
  onQuery: (value: string) => void;
  onKind: (value: string) => void;
}) {
  return (
    <div className="shell-drive-controls">
      <div className="shell-drive-search">
        <SearchIcon size={14} aria-hidden="true" />
        <Input
          aria-label="Search artifacts and boards"
          placeholder="Search artifacts and boards…"
          value={query}
          onChange={event => onQuery(event.currentTarget.value)}
        />
      </div>
      <div
        className="shell-drive-filters"
        role="group"
        aria-label="Filter by kind"
      >
        {KINDS.map(option => (
          <button
            key={option.value}
            type="button"
            className="shell-drive-filter"
            data-active={kind === option.value}
            onClick={() => onKind(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function DriveLoading() {
  return (
    <div className="shell-empty-state">
      <span className="shell-spinner" aria-hidden="true" />
      <p>Loading artifacts…</p>
    </div>
  );
}

function DriveEmpty({
  hasArtifacts,
  onRefresh,
}: {
  hasArtifacts: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="shell-drive-empty">
      <p>
        {hasArtifacts
          ? "No artifacts match these filters."
          : "No artifacts yet. Ask Breezy in a thread to build a site, deck, doc, or other preview."}
      </p>
      <button type="button" className="shell-library-back" onClick={onRefresh}>
        Refresh
      </button>
    </div>
  );
}

type IDriveGridProps = {
  filtered: IArtifactSummary[];
  filteredBoards: IBoardSummary[];
  canManage: (artifact: IArtifactSummary) => boolean;
  onOpen: (artifact: IArtifactSummary) => void;
  onOpenBoard: (board: IBoardSummary) => void;
  onRename: (artifact: IArtifactSummary) => void;
  onArchive: (artifact: IArtifactSummary) => void;
};

function DriveGrid({
  filtered,
  filteredBoards,
  canManage,
  onOpen,
  onOpenBoard,
  onRename,
  onArchive,
}: IDriveGridProps) {
  return (
    <div className="shell-drive-grid">
      {filteredBoards.map(board => (
        <BoardCard
          key={board.id}
          board={board}
          onOpen={() => onOpenBoard(board)}
        />
      ))}
      {filtered.map(artifact => (
        <ArtifactCard
          key={artifact.id}
          artifact={artifact}
          canManage={canManage(artifact)}
          onOpen={() => onOpen(artifact)}
          onRename={() => onRename(artifact)}
          onArchive={() => onArchive(artifact)}
        />
      ))}
    </div>
  );
}

const driveItemCount = (
  artifacts: IArtifactSummary[] | null,
  boards: IBoardSummary[] | null,
) => (artifacts?.length ?? 0) + (boards?.length ?? 0);

function DriveContent({
  artifacts,
  boards,
  filtered,
  filteredBoards,
  error,
  ...gridProps
}: IDriveGridProps & {
  artifacts: IArtifactSummary[] | null;
  boards: IBoardSummary[] | null;
  error: string;
  onRefresh: () => void;
}) {
  if (error) {
    return (
      <p className="shell-form-error" role="alert">
        {error}
      </p>
    );
  }
  if (artifacts === null && boards === null) return <DriveLoading />;
  if (filtered.length === 0 && filteredBoards.length === 0) {
    return (
      <DriveEmpty
        hasArtifacts={driveItemCount(artifacts, boards) > 0}
        onRefresh={gridProps.onRefresh}
      />
    );
  }
  return (
    <DriveGrid
      {...gridProps}
      filtered={filtered}
      filteredBoards={filteredBoards}
    />
  );
}

function DriveHeader({
  query,
  kind,
  onQuery,
  onKind,
}: {
  query: string;
  kind: string;
  onQuery: (value: string) => void;
  onKind: (value: string) => void;
}) {
  return (
    <header className="shell-page-header shell-drive-header">
      <div>
        <p className="shell-eyebrow">Artifacts & boards</p>
        <h1>Drive</h1>
        <span>
          Everything agents and teammates have built across the threads you can
          see.
        </span>
      </div>
      <DriveControls
        query={query}
        kind={kind}
        onQuery={onQuery}
        onKind={onKind}
      />
    </header>
  );
}

type IDriveViewState = {
  query: string;
  setQuery: (value: string) => void;
  kind: string;
  setKind: (value: string) => void;
  renaming: IArtifactSummary | null;
  setRenaming: React.Dispatch<React.SetStateAction<IArtifactSummary | null>>;
  archiving: IArtifactSummary | null;
  setArchiving: React.Dispatch<React.SetStateAction<IArtifactSummary | null>>;
  artifacts: IArtifactSummary[] | null;
  boards: IBoardSummary[] | null;
  error: string;
  load: () => void;
};

const useDriveViewState = (
  transport: IShellTransport,
  workspaceId: string | undefined,
): IDriveViewState => {
  const [query, setQuery] = React.useState("");
  const [kind, setKind] = React.useState("all");
  const [renaming, setRenaming] = React.useState<IArtifactSummary | null>(null);
  const [archiving, setArchiving] = React.useState<IArtifactSummary | null>(
    null,
  );
  const artifactFeed = useDriveArtifacts(transport, workspaceId);
  const boardFeed = useDriveBoards(transport, workspaceId);
  const load = () => {
    artifactFeed.load();
    boardFeed.load();
  };
  return {
    query,
    setQuery,
    kind,
    setKind,
    renaming,
    setRenaming,
    archiving,
    setArchiving,
    artifacts: artifactFeed.artifacts,
    boards: boardFeed.boards,
    error: artifactFeed.error || boardFeed.error,
    load,
  };
};

function DriveDialogsSection({
  view,
  transport,
}: {
  view: IDriveViewState;
  transport: IShellTransport;
}) {
  return (
    <DriveDialogs
      renaming={view.renaming}
      archiving={view.archiving}
      transport={transport}
      onCloseRename={() => view.setRenaming(null)}
      onCloseArchive={() => view.setArchiving(null)}
      onChanged={() => {
        view.setRenaming(null);
        view.setArchiving(null);
        view.load();
      }}
    />
  );
}

const useDriveBoardOpener = (state: ShellState) => {
  const navigate = useNavigate();
  return (board: IBoardSummary) => {
    const accountId = state.activeAccountId ?? state.home?.workspace.id;
    if (!accountId) return;
    navigate(
      `/a/${encodeURIComponent(accountId)}/library?category=boards&board=${encodeURIComponent(board.id)}`,
    );
  };
};

export function DriveView({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  const openBoard = useDriveBoardOpener(state);
  const view = useDriveViewState(transport, state.home?.workspace.id);
  const principal = state.home?.role === "principal";
  const meId = state.me?.user.id ?? "";
  const filtered = filterDriveArtifacts(view.artifacts ?? [], {
    kind: view.kind,
    query: view.query,
  });
  const filteredBoards = filterDriveBoards(view.boards ?? [], {
    kind: view.kind,
    query: view.query,
  });
  return (
    <div className="shell-drive-view">
      <DriveHeader
        query={view.query}
        kind={view.kind}
        onQuery={view.setQuery}
        onKind={view.setKind}
      />
      <DriveContent
        artifacts={view.artifacts}
        boards={view.boards}
        filtered={filtered}
        filteredBoards={filteredBoards}
        error={view.error}
        canManage={artifact => principal || artifact.createdBy === meId}
        onOpen={artifact => api.openArtifact(artifact.threadId, artifact.id)}
        onOpenBoard={openBoard}
        onRename={view.setRenaming}
        onArchive={view.setArchiving}
        onRefresh={view.load}
      />
      <DriveDialogsSection view={view} transport={transport} />
    </div>
  );
}
