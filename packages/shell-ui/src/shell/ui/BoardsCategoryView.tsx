import * as React from "react";
import { BoardApp } from "@uikit/board";
import type { StateOf } from "@ui-sdk/core";
import type { IBoardSummary } from "@uikit/shell-api/contracts";
import { LayoutDashboardIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { shell } from "../shell";
import type { IShellTransport } from "../transport/types";
import {
  createBoardCloud,
  createShellBoardRuntime,
} from "./studio/boardRuntime";

type ShellState = StateOf<typeof shell, "root">;
type BoardListState = {
  boards: IBoardSummary[] | null;
  setBoards: React.Dispatch<React.SetStateAction<IBoardSummary[] | null>>;
  error: string;
  setError: React.Dispatch<React.SetStateAction<string>>;
};

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

const useBoardsList = (
  transport: IShellTransport,
  workspaceId: string,
): BoardListState => {
  const [boards, setBoards] = React.useState<IBoardSummary[] | null>(() =>
    transport.listWorkspaceBoards ? null : [],
  );
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    if (!transport.listWorkspaceBoards) return;
    transport
      .listWorkspaceBoards(workspaceId)
      .then(next => {
        setBoards(next.boards);
        setError("");
      })
      .catch(cause => {
        setBoards(current => current ?? []);
        setError(errorText(cause));
      });
  }, [transport, workspaceId]);
  React.useEffect(() => load(), [load]);
  return { boards, setBoards, error, setError };
};

const useBoardEditorActions = (
  transport: IShellTransport,
  board: IBoardSummary,
  title: string,
  onChanged: (board: IBoardSummary) => void,
  onArchived: (boardId: string) => void,
) => {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const rename = async () => {
    const next = title.trim();
    if (!next || next === board.title || !transport.renameBoard) return;
    setBusy(true);
    setError("");
    try {
      onChanged(await transport.renameBoard(board.id, { title: next }));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  const archive = async () => {
    if (!transport.archiveBoard) return;
    if (!window.confirm(`Archive ${board.title}?`)) return;
    setBusy(true);
    setError("");
    try {
      await transport.archiveBoard(board.id);
      onArchived(board.id);
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };
  return { busy, error, rename, archive };
};

function BoardEditorBar({
  title,
  busy,
  onTitle,
  onBack,
  onRename,
  onArchive,
}: {
  title: string;
  busy: boolean;
  onTitle: (value: string) => void;
  onBack: () => void;
  onRename: () => void;
  onArchive: () => void;
}) {
  return (
    <div className="shell-library-board-editor-bar">
      <button type="button" className="shell-library-back" onClick={onBack}>
        ← Boards
      </button>
      <input
        className="shell-library-board-title-input"
        aria-label="Board title"
        value={title}
        onChange={event => onTitle(event.currentTarget.value)}
        onBlur={onRename}
        onKeyDown={event => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      <button type="button" disabled={busy} onClick={onArchive}>
        <Trash2Icon size={13} aria-hidden="true" /> Archive
      </button>
    </div>
  );
}

function BoardEditorSurface({
  state,
  transport,
  board,
}: {
  state: ShellState;
  transport: IShellTransport;
  board: IBoardSummary;
}) {
  const cloud = React.useMemo(() => createBoardCloud(transport), [transport]);
  const runtime = React.useMemo(
    () => createShellBoardRuntime(transport),
    [transport],
  );
  const user = state.me?.user
    ? {
        id: state.me.user.id,
        email: state.me.user.email,
        name: state.me.user.name,
        picture: state.me.user.picture,
      }
    : null;
  return (
    <div className="shell-studio-board-wrap shell-library-board-surface">
      <div className="shell-studio-board">
        <BoardApp
          key={`${board.id}:${board.role}`}
          docId={board.id}
          cloud={cloud}
          role={board.role}
          user={user}
          runtime={runtime}
        />
      </div>
    </div>
  );
}

function BoardEditor({
  state,
  transport,
  board,
  onBack,
  onChanged,
  onArchived,
}: {
  state: ShellState;
  transport: IShellTransport;
  board: IBoardSummary;
  onBack: () => void;
  onChanged: (board: IBoardSummary) => void;
  onArchived: (boardId: string) => void;
}) {
  const [title, setTitle] = React.useState(board.title);
  const actions = useBoardEditorActions(
    transport,
    board,
    title,
    onChanged,
    onArchived,
  );
  return (
    <div className="shell-library-board-editor">
      <BoardEditorBar
        title={title}
        busy={actions.busy}
        onTitle={setTitle}
        onBack={onBack}
        onRename={() => void actions.rename()}
        onArchive={() => void actions.archive()}
      />
      {actions.error ? (
        <p className="shell-form-error" role="alert">
          {actions.error}
        </p>
      ) : null}
      <BoardEditorSurface state={state} transport={transport} board={board} />
    </div>
  );
}

function BoardGrid({
  boards,
  onOpen,
}: {
  boards: readonly IBoardSummary[];
  onOpen: (boardId: string) => void;
}) {
  if (boards.length === 0) {
    return (
      <p className="shell-library-empty">
        No boards yet. Create one to start collaborating with your team and
        Breezy.
      </p>
    );
  }
  return (
    <div className="shell-library-grid">
      {boards.map(board => (
        <button
          key={board.id}
          type="button"
          className="shell-library-card shell-library-card-button"
          onClick={() => onOpen(board.id)}
        >
          <span className="shell-library-glyph" aria-hidden="true">
            <LayoutDashboardIcon size={16} />
          </span>
          <strong>{board.title}</strong>
          <span>
            Jam board · {board.commentCount}{" "}
            {board.commentCount === 1 ? "comment" : "comments"}
          </span>
        </button>
      ))}
    </div>
  );
}

function BoardsView({
  boards,
  error,
  busy,
  newTitle,
  onNewTitle,
  onCreate,
  onOpen,
}: {
  boards: IBoardSummary[] | null;
  error: string;
  busy: boolean;
  newTitle: string;
  onNewTitle: (value: string) => void;
  onCreate: () => void;
  onOpen: (boardId: string) => void;
}) {
  return (
    <div className="shell-library-boards">
      <form
        className="shell-library-boards-create"
        onSubmit={event => {
          event.preventDefault();
          onCreate();
        }}
      >
        <input
          aria-label="New board title"
          placeholder="New board title"
          value={newTitle}
          onChange={event => onNewTitle(event.currentTarget.value)}
        />
        <button type="submit" disabled={busy}>
          <PlusIcon size={14} aria-hidden="true" /> New board
        </button>
      </form>
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {boards === null ? (
        <p className="shell-library-empty">Loading boards…</p>
      ) : (
        <BoardGrid boards={boards} onOpen={onOpen} />
      )}
    </div>
  );
}

const useCreateBoard = (
  transport: IShellTransport,
  workspaceId: string,
  list: BoardListState,
  onCreated: (boardId: string) => void,
) => {
  const [newTitle, setNewTitle] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const create = async () => {
    if (!transport.createBoard) return;
    setBusy(true);
    list.setError("");
    try {
      const board = await transport.createBoard(workspaceId, {
        title: newTitle.trim() || undefined,
      });
      list.setBoards(current => [board, ...(current ?? [])]);
      setNewTitle("");
      onCreated(board.id);
    } catch (cause) {
      list.setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  return { newTitle, setNewTitle, busy, create };
};

const updateBoardInList = (list: BoardListState, updated: IBoardSummary) => {
  list.setBoards(current =>
    (current ?? []).map(board => (board.id === updated.id ? updated : board)),
  );
};

const removeBoardFromList = (list: BoardListState, boardId: string) => {
  list.setBoards(current =>
    (current ?? []).filter(board => board.id !== boardId),
  );
};

export function BoardsCategoryView({
  state,
  workspaceId,
  transport,
}: {
  state: ShellState;
  workspaceId: string;
  transport: IShellTransport;
}) {
  const list = useBoardsList(transport, workspaceId);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const creation = useCreateBoard(transport, workspaceId, list, setSelectedId);
  const selected = list.boards?.find(board => board.id === selectedId) ?? null;
  if (selected) {
    return (
      <BoardEditor
        state={state}
        transport={transport}
        board={selected}
        onBack={() => setSelectedId(null)}
        onChanged={updated => updateBoardInList(list, updated)}
        onArchived={boardId => {
          removeBoardFromList(list, boardId);
          setSelectedId(null);
        }}
      />
    );
  }
  return (
    <BoardsView
      boards={list.boards}
      error={list.error}
      busy={creation.busy}
      newTitle={creation.newTitle}
      onNewTitle={creation.setNewTitle}
      onCreate={() => void creation.create()}
      onOpen={setSelectedId}
    />
  );
}
