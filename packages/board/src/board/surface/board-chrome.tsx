import * as React from "react";
import { Autosave } from "../chrome/autosave";
import { DocumentStatus } from "../chrome/status/status";
import { bottomBarLayout, type BottomToolId } from "../chrome/bottom-layout";
import { Toolbar } from "../chrome/toolbar";
import { ToolbarOverflowItems } from "../chrome/toolbar-overflow";
import type { ToolbarProps } from "../chrome/toolbar-types";
import { ZoomBar } from "../chrome/zoom-bar";
import type { IBoardSurface } from "./use-board-surface";
import { useBoardWidth } from "./use-visual-viewport";

type IBoardChromeProps = { board: IBoardSurface };

const toggleBoardComments = (board: IBoardSurface) => {
  if (board.features.externalComments) {
    board.onOpenComments?.();
    return;
  }
  board.toggles.toggleComments();
};

const changeBoardTitle = (board: IBoardSurface, title: string) => {
  board.api.setTitle(title);
  board.onTitleChange?.(title);
};

const boardSignInHref = (docId: string | undefined) =>
  docId
    ? `/login?next=${encodeURIComponent(`/board/${docId}`)}`
    : "/login?next=/board";

const boardCommentStatus = (board: IBoardSurface) => ({
  commentCount: board.comments.loaded ? board.comments.total : 0,
  commentUnread: board.comments.loaded ? board.comments.unread : 0,
  commentsOpen: board.features.externalComments ? false : board.ui.commentsOpen,
});

const canUseBoardAgent = (board: IBoardSurface) =>
  Boolean(
    board.features.agent &&
    board.docId &&
    board.user &&
    board.role !== "viewer",
  );

const BoardStatus = ({ board }: IBoardChromeProps) => {
  const { state, ui, toggles, presence, user, readOnly } = board;
  const { features } = board;
  const commentStatus = boardCommentStatus(board);
  return (
    <DocumentStatus
      title={state.doc.title}
      users={presence.presence}
      readOnly={readOnly}
      canShare={features.share && Boolean(board.docId)}
      user={user}
      {...commentStatus}
      canComment={board.canComment}
      agentOpen={ui.agentOpen}
      canAgent={canUseBoardAgent(board)}
      onToggleComments={() => toggleBoardComments(board)}
      onToggleAgent={toggles.toggleAgent}
      signInHref={boardSignInHref(board.docId)}
      onShare={() => ui.setShareOpen(true)}
      onTitleChange={next => changeBoardTitle(board, next)}
      showAccount={features.account}
      showBack={!features.embedded}
      showTitle={!features.externalComments}
      canRenameTitle={features.renameTitle}
    />
  );
};

const filterTools = (ids: readonly BottomToolId[], images: boolean) =>
  images ? ids : ids.filter(id => id !== "images" && id !== "icons");

const bottomToolbarProps = (board: IBoardSurface): ToolbarProps => ({
  state: board.state,
  api: board.api,
  readOnly: board.readOnly,
  canComment: board.canComment,
  commentMode: board.ui.commentMode,
  onSearchImages: () => board.ui.openImageSearch("image"),
  onSearchIcons: () => board.ui.openImageSearch("icon"),
  onToggleComment: board.toggles.toggleCommentMode,
  onExitComment: board.toggles.exitCommentMode,
});

const useBoardBottomState = (board: IBoardSurface) => {
  const bottomRef = React.useRef<HTMLDivElement>(null);
  const width = useBoardWidth(bottomRef);
  const layout = bottomBarLayout(
    width,
    board.canComment,
    board.readOnly,
    Boolean(board.bottomActions),
  );
  return {
    bottomRef,
    layout,
    allowedTools: filterTools(layout.visibleTools, board.features.images),
    overflowTools: filterTools(layout.overflowTools, board.features.images),
    toolbarProps: bottomToolbarProps(board),
  };
};

const BoardBottom = ({ board }: IBoardChromeProps) => {
  const { bottomRef, layout, allowedTools, overflowTools, toolbarProps } =
    useBoardBottomState(board);
  const renderMenuTools = overflowTools.length
    ? (onClose: () => void) => (
        <ToolbarOverflowItems
          {...toolbarProps}
          tools={overflowTools}
          onClose={onClose}
        />
      )
    : undefined;
  return (
    <div className="board-bottom" ref={bottomRef}>
      <Toolbar {...toolbarProps} visibleTools={allowedTools} />
      {board.readOnly && !board.canComment ? null : (
        <span className="board-bottom-divider" />
      )}
      <ZoomBar
        state={board.state}
        api={board.api}
        compactView={layout.compact}
        canHistory={Boolean(board.docId && board.features.versions)}
        showNavigation={!board.features.embedded}
        historyOpen={board.ui.historyOpen}
        onToggleHistory={board.toggles.toggleHistory}
        renderMenuTools={renderMenuTools}
        onCommand={() => board.ui.setCommandOpen(true)}
        onExportPng={() => void board.boardExport.exportPng()}
        onExportPdf={() => void board.boardExport.exportPdf()}
        exporting={board.boardExport.exporting}
      />
      {board.bottomActions ? (
        <>
          <span className="board-bottom-divider" />
          {board.bottomActions}
        </>
      ) : null}
    </div>
  );
};

export function BoardChrome({ board }: IBoardChromeProps) {
  return (
    <>
      {board.ui.chromeHidden ? null : (
        <>
          <BoardStatus board={board} />
          <BoardBottom board={board} />
        </>
      )}
      <Autosave state={board.state} api={board.api} enabled={!board.docId} />
    </>
  );
}
