import * as React from "react";
import { BoardApp } from "@uikit/board";
import type { StateOf } from "@ui-sdk/core";
import type {
  IBoardSummary,
  IBoardTemplate,
  IBoardThreadLink,
} from "@uikit/shell-api/contracts";
import { useLocation } from "react-router-dom";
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

type ILinkState = {
  links: IBoardThreadLink[] | null;
  error: string;
  setError: React.Dispatch<React.SetStateAction<string>>;
  load: () => void;
};

const useBoardLinks = (
  transport: IShellTransport,
  boardId: string,
): ILinkState => {
  const [links, setLinks] = React.useState<IBoardThreadLink[] | null>(() =>
    transport.getBoardLinks ? null : [],
  );
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    if (!transport.getBoardLinks) return;
    transport
      .getBoardLinks(boardId)
      .then(next => {
        setLinks(next.links);
        setError("");
      })
      .catch(cause => setError(errorText(cause)));
  }, [boardId, transport]);
  React.useEffect(() => load(), [load]);
  return { links, error, setError, load };
};

const useBoardThreadLinkActions = (
  transport: IShellTransport,
  boardId: string,
  links: ILinkState,
  selectedThreadId: string,
  write: boolean,
) => {
  const [busy, setBusy] = React.useState(false);
  const link = async () => {
    if (!selectedThreadId || !transport.linkThreadResource) return;
    setBusy(true);
    links.setError("");
    try {
      await transport.linkThreadResource(selectedThreadId, boardId, {
        inspect: true,
        use: true,
        write,
      });
      links.load();
    } catch (cause) {
      links.setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  const unlink = async (threadId: string) => {
    if (!transport.unlinkThreadResource) return;
    setBusy(true);
    links.setError("");
    try {
      await transport.unlinkThreadResource(threadId, boardId);
      links.load();
    } catch (cause) {
      links.setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  return { busy, link, unlink };
};

function LinkedThreadChips({
  links,
  busy,
  onUnlink,
}: {
  links: IBoardThreadLink[] | null;
  busy: boolean;
  onUnlink: (threadId: string) => void;
}) {
  if (links === null) return <span>Loading links…</span>;
  if (links.length === 0) return <span>Not linked to any thread.</span>;
  return links.map(link => (
    <span className="shell-board-link-chip" key={link.threadId}>
      {link.title} · {link.access.write ? "Can edit" : "View only"}
      <button
        type="button"
        disabled={busy}
        onClick={() => onUnlink(link.threadId)}
      >
        Unlink
      </button>
    </span>
  ));
}

function LinkThreadForm({
  threads,
  threadId,
  write,
  busy,
  onThread,
  onWrite,
  onLink,
}: {
  threads: Array<{ id: string; title: string }>;
  threadId: string;
  write: boolean;
  busy: boolean;
  onThread: (value: string) => void;
  onWrite: (value: boolean) => void;
  onLink: () => void;
}) {
  return (
    <div className="shell-board-links-form">
      <select
        aria-label="Thread to link"
        value={threadId}
        onChange={event => onThread(event.currentTarget.value)}
      >
        <option value="">Choose a thread…</option>
        {threads.map(thread => (
          <option key={thread.id} value={thread.id}>
            {thread.title}
          </option>
        ))}
      </select>
      <select
        aria-label="Link access"
        value={write ? "write" : "view"}
        onChange={event => onWrite(event.currentTarget.value === "write")}
      >
        <option value="write">Can edit</option>
        <option value="view">View only</option>
      </select>
      <button type="button" disabled={!threadId || busy} onClick={onLink}>
        Link board
      </button>
    </div>
  );
}

function BoardThreadLinks({
  state,
  transport,
  board,
}: {
  state: ShellState;
  transport: IShellTransport;
  board: IBoardSummary;
}) {
  const links = useBoardLinks(transport, board.id);
  const threads = (state.home?.threads ?? []).filter(
    thread => !thread.readOnly,
  );
  const [threadId, setThreadId] = React.useState("");
  const [write, setWrite] = React.useState(true);
  const actions = useBoardThreadLinkActions(
    transport,
    board.id,
    links,
    threadId,
    write,
  );
  return (
    <div className="shell-board-links">
      <div className="shell-board-links-list">
        <LinkedThreadChips
          links={links.links}
          busy={actions.busy}
          onUnlink={id => void actions.unlink(id)}
        />
      </div>
      <LinkThreadForm
        threads={threads}
        threadId={threadId}
        write={write}
        busy={actions.busy}
        onThread={setThreadId}
        onWrite={setWrite}
        onLink={() => void actions.link()}
      />
      {links.error ? (
        <p className="shell-form-error" role="alert">
          {links.error}
        </p>
      ) : null}
    </div>
  );
}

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

const useBoardShare = (transport: IShellTransport, boardId: string) => {
  const [token, setToken] = React.useState<string | null | undefined>(() =>
    transport.getBoardShare ? undefined : null,
  );
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    if (!transport.getBoardShare) return;
    transport
      .getBoardShare(boardId)
      .then(next => setToken(next.token))
      .catch(cause => setError(errorText(cause)));
  }, [boardId, transport]);
  React.useEffect(() => load(), [load]);
  const toggle = async () => {
    if (!transport.setBoardShare) return;
    setBusy(true);
    setError("");
    try {
      const next = await transport.setBoardShare(boardId, token === null);
      setToken(next.token);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  return { token, busy, error, toggle };
};

function BoardShareControl({
  transport,
  board,
}: {
  transport: IShellTransport;
  board: IBoardSummary;
}) {
  const share = useBoardShare(transport, board.id);
  const link = share.token
    ? `${window.location.origin}/share/boards/${share.token}`
    : "";
  return (
    <div className="shell-board-links shell-board-share">
      <div className="shell-board-links-form">
        <button
          type="button"
          disabled={share.busy}
          onClick={() => void share.toggle()}
        >
          {share.token ? "Disable public link" : "Enable public link"}
        </button>
        {link ? (
          <>
            <input
              readOnly
              aria-label="Public board link"
              value={link}
              onFocus={event => event.currentTarget.select()}
            />
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(link)}
            >
              Copy link
            </button>
          </>
        ) : share.token === undefined ? (
          <span>Loading share link…</span>
        ) : null}
      </div>
      {share.error ? (
        <p className="shell-form-error" role="alert">
          {share.error}
        </p>
      ) : null}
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
      <BoardThreadLinks state={state} transport={transport} board={board} />
      <BoardShareControl transport={transport} board={board} />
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

function CreateBoardForm({
  newTitle,
  onNewTitle,
  template,
  onTemplate,
  busy,
  onCreate,
}: {
  newTitle: string;
  onNewTitle: (value: string) => void;
  template: IBoardTemplate;
  onTemplate: (value: IBoardTemplate) => void;
  busy: boolean;
  onCreate: () => void;
}) {
  return (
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
      <select
        aria-label="Board template"
        value={template}
        onChange={event =>
          onTemplate(event.currentTarget.value as IBoardTemplate)
        }
      >
        <option value="blank">Blank</option>
        <option value="brainstorm">Brainstorm</option>
        <option value="kanban">Kanban</option>
        <option value="retro">Retrospective</option>
      </select>
      <button type="submit" disabled={busy}>
        <PlusIcon size={14} aria-hidden="true" /> New board
      </button>
    </form>
  );
}

function BoardsView({
  boards,
  error,
  busy,
  newTitle,
  onNewTitle,
  template,
  onTemplate,
  onCreate,
  onOpen,
}: {
  boards: IBoardSummary[] | null;
  error: string;
  busy: boolean;
  newTitle: string;
  onNewTitle: (value: string) => void;
  template: IBoardTemplate;
  onTemplate: (value: IBoardTemplate) => void;
  onCreate: () => void;
  onOpen: (boardId: string) => void;
}) {
  return (
    <div className="shell-library-boards">
      <CreateBoardForm
        newTitle={newTitle}
        onNewTitle={onNewTitle}
        template={template}
        onTemplate={onTemplate}
        busy={busy}
        onCreate={onCreate}
      />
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
  const [template, setTemplate] = React.useState<IBoardTemplate>("blank");
  const [busy, setBusy] = React.useState(false);
  const create = async () => {
    if (!transport.createBoard) return;
    setBusy(true);
    list.setError("");
    try {
      const board = await transport.createBoard(workspaceId, {
        title: newTitle.trim() || undefined,
        template,
      });
      list.setBoards(current => [board, ...(current ?? [])]);
      setNewTitle("");
      setTemplate("blank");
      onCreated(board.id);
    } catch (cause) {
      list.setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  return { newTitle, setNewTitle, template, setTemplate, busy, create };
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
  const location = useLocation();
  const list = useBoardsList(transport, workspaceId);
  const [selectedId, setSelectedId] = React.useState<string | null>(() =>
    new URLSearchParams(location.search).get("board"),
  );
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
      template={creation.template}
      onTemplate={creation.setTemplate}
      onCreate={() => void creation.create()}
      onOpen={setSelectedId}
    />
  );
}
