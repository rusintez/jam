import * as React from "react";
import { Autosave } from "../chrome/autosave";
import { DocumentStatus } from "../chrome/status/status";
import { bottomBarLayout } from "../chrome/bottom-layout";
import { Toolbar } from "../chrome/toolbar";
import { ToolbarOverflowItems } from "../chrome/toolbar-overflow";
import type { ToolbarProps } from "../chrome/toolbar-types";
import { ZoomBar } from "../chrome/zoom-bar";
import type { IBoardSurface } from "./use-board-surface";
import { useViewportWidth } from "./use-visual-viewport";

type IBoardChromeProps = { board: IBoardSurface };

const BoardStatus = ({ board }: IBoardChromeProps) => {
  const { state, comments, ui, toggles, presence, docId, user, readOnly } =
    board;
  return (
    <DocumentStatus
      title={state.doc.title}
      users={presence.presence}
      readOnly={readOnly}
      canShare={Boolean(docId)}
      user={user}
      commentCount={comments.loaded ? comments.total : 0}
      commentUnread={comments.loaded ? comments.unread : 0}
      commentsOpen={ui.commentsOpen}
      canComment={board.canComment}
      agentOpen={ui.agentOpen}
      canAgent={Boolean(docId && user && board.role !== "viewer")}
      onToggleComments={toggles.toggleComments}
      onToggleAgent={toggles.toggleAgent}
      signInHref={
        docId
          ? `/login?next=${encodeURIComponent(`/board/${docId}`)}`
          : "/login?next=/board"
      }
      onShare={() => ui.setShareOpen(true)}
      onTitleChange={next => board.api.setTitle(next)}
    />
  );
};

const BoardBottom = ({ board }: IBoardChromeProps) => {
  const width = useViewportWidth();
  const layout = bottomBarLayout(width, board.canComment, board.readOnly);
  const toolbarProps: ToolbarProps = {
    state: board.state,
    api: board.api,
    readOnly: board.readOnly,
    canComment: board.canComment,
    commentMode: board.ui.commentMode,
    onSearchImages: () => board.ui.openImageSearch("image"),
    onSearchIcons: () => board.ui.openImageSearch("icon"),
    onToggleComment: board.toggles.toggleCommentMode,
    onExitComment: board.toggles.exitCommentMode,
  };
  const renderMenuTools = layout.overflowTools.length
    ? (onClose: () => void) => (
        <ToolbarOverflowItems
          {...toolbarProps}
          tools={layout.overflowTools}
          onClose={onClose}
        />
      )
    : undefined;
  return (
    <div className="board-bottom">
      <Toolbar {...toolbarProps} visibleTools={layout.visibleTools} />
      {board.readOnly && !board.canComment ? null : (
        <span className="board-bottom-divider" />
      )}
      <ZoomBar
        state={board.state}
        api={board.api}
        compactView={layout.compact}
        canHistory={Boolean(board.docId)}
        historyOpen={board.ui.historyOpen}
        onToggleHistory={board.toggles.toggleHistory}
        renderMenuTools={renderMenuTools}
        onCommand={() => board.ui.setCommandOpen(true)}
        onExportPng={() => void board.boardExport.exportPng()}
        onExportPdf={() => void board.boardExport.exportPdf()}
        exporting={board.boardExport.exporting}
      />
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
