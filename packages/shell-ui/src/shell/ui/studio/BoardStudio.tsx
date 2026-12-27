import * as React from "react";
import { BoardApp, type IBoardCloud, type IBoardRuntime } from "@uikit/board";
import { CheckIcon, LinkIcon } from "lucide-react";
import { useLocation } from "react-router-dom";
import type { StateOf } from "@ui-sdk/core";
import type {
  IArtifactSummary,
  IBoardSummary,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { createBoardCloud, createShellBoardRuntime } from "./boardRuntime";
import { StudioCommentsModal } from "./StudioCommentsModal";
import { StudioCloseButton, StudioHeader } from "./StudioHeader";
import { StudioItemMenu } from "./StudioItemMenu";
import {
  useBoardStudioComments,
  type IBoardStudioComments,
} from "./useBoardStudioComments";

type ShellState = StateOf<typeof shell, "root">;

function CopyBoardLinkButton() {
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    await navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      type="button"
      className="board-icon-btn"
      onClick={() => void copy()}
      aria-label="Copy board link"
      title="Copy board link"
    >
      {copied ? <CheckIcon size={17} /> : <LinkIcon size={17} />}
    </button>
  );
}

function BoardStudioComments({
  board,
  comments,
  agentRun,
  selectedCommentId,
  onSelectComment,
  onClose,
}: {
  board: IBoardSummary;
  comments: IBoardStudioComments;
  agentRun: IThreadRun | null;
  selectedCommentId: string | null;
  onSelectComment: (commentId: string) => void;
  onClose: () => void;
}) {
  return (
    <StudioCommentsModal
      comments={comments.comments}
      canResolve={comment =>
        comment.parentId === null && board.role !== "viewer"
      }
      agentRun={agentRun}
      selectedCommentId={selectedCommentId}
      focusedThread={null}
      busyId={comments.busyId}
      resolvingAll={comments.resolvingAll}
      error={comments.error}
      emptyText="No comments yet. Use the comment tool to pin feedback to the board."
      onClose={onClose}
      onResolve={comments.resolve}
      onResolveAll={comments.resolveAll}
      onSelectComment={onSelectComment}
      onReply={comments.reply}
    />
  );
}

const useBoardStudioCore = (
  state: ShellState,
  transport: IShellTransport,
  board: IBoardSummary,
) => {
  const location = useLocation();
  const threadId = state.snapshot?.thread.id;
  const commentThreadId =
    new URLSearchParams(location.search).get("comment") ?? undefined;
  const cloud = React.useMemo(() => createBoardCloud(transport), [transport]);
  const runtime = React.useMemo(
    () =>
      createShellBoardRuntime(transport, {
        threadId,
        commentThreadId,
        externalComments: true,
      }),
    [commentThreadId, threadId, transport],
  );
  const comments = useBoardStudioComments(board.id, runtime.comments);
  return { cloud, runtime, comments };
};

const useBoardCommentsModal = () => {
  const [open, setOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        (event.target.closest("[data-studio-comment-surface]") ||
          event.target.closest(".board-comments-button"))
      ) {
        return;
      }
      setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [open]);
  return { open, setOpen, selected, setSelected };
};

type IBoardStudioCore = {
  cloud: IBoardCloud;
  runtime: IBoardRuntime;
  comments: IBoardStudioComments;
};

type IBoardCommentsModal = {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selected: string | null;
  setSelected: React.Dispatch<React.SetStateAction<string | null>>;
};

type IBoardStudioProps = {
  state: ShellState;
  transport: IShellTransport;
  board: IBoardSummary;
  boards: readonly IBoardSummary[];
  artifacts: readonly IArtifactSummary[];
  agentRun: IThreadRun | null;
  onSelectBoard: (boardId: string) => void;
  onSelectArtifact: (artifactId: string) => void;
  onClose: () => void;
};

function BoardStudioTopbar({
  board,
  boards,
  artifacts,
  onSelectBoard,
  onSelectArtifact,
  onClose,
}: Pick<
  IBoardStudioProps,
  | "board"
  | "boards"
  | "artifacts"
  | "onSelectBoard"
  | "onSelectArtifact"
  | "onClose"
>) {
  return (
    <StudioHeader>
      <StudioItemMenu
        boards={boards}
        artifacts={artifacts}
        selection={{ kind: "board", id: board.id }}
        onSelectBoard={onSelectBoard}
        onSelectArtifact={onSelectArtifact}
      />
      <StudioCloseButton onClose={onClose} />
    </StudioHeader>
  );
}

function BoardStudioContent({
  props,
  core,
  modal,
}: {
  props: IBoardStudioProps;
  core: IBoardStudioCore;
  modal: IBoardCommentsModal;
}) {
  const { board, state, agentRun } = props;
  return (
    <>
      <div className="shell-studio-board">
        <BoardApp
          key={`${board.id}:${board.role}`}
          docId={board.id}
          cloud={core.cloud}
          role={board.role}
          user={state.me?.user ?? null}
          runtime={core.runtime}
          bottomActions={<CopyBoardLinkButton />}
          onOpenComments={() => modal.setOpen(open => !open)}
        />
      </div>
      {modal.open ? (
        <BoardStudioComments
          board={board}
          comments={core.comments}
          agentRun={agentRun}
          selectedCommentId={modal.selected}
          onSelectComment={modal.setSelected}
          onClose={() => modal.setOpen(false)}
        />
      ) : null}
    </>
  );
}

export function BoardStudio(props: IBoardStudioProps) {
  const core = useBoardStudioCore(props.state, props.transport, props.board);
  const modal = useBoardCommentsModal();
  return (
    <div className="shell-studio-board-wrap">
      <BoardStudioTopbar
        board={props.board}
        boards={props.boards}
        artifacts={props.artifacts}
        onSelectBoard={props.onSelectBoard}
        onSelectArtifact={props.onSelectArtifact}
        onClose={props.onClose}
      />
      <BoardStudioContent props={props} core={core} modal={modal} />
    </div>
  );
}
