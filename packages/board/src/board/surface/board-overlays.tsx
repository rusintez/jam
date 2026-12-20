import * as React from "react";
import { AgentPanel } from "../agent-panel";
import { AgentErrorBoundary } from "../agent-boundary";
import { CommentsPane } from "../comments";
import { CommandPalette } from "../menus/command-palette";
import { ImageSearchDialog } from "../chrome/image-search";
import { ObjectContextMenu } from "../connectors/context-menu";
import { ShareDialog } from "../share/share-dialog";
import { VersionPanel } from "../versions/panel";
import { BoardCloudScreens } from "./board-cloud-screens";
import { BoardCommentOverlays } from "./board-comment-overlays";
import type { IBoardSurface } from "./use-board-surface";

type IBoardOverlaysProps = { board: IBoardSurface };

const AgentPanelSection = ({ board }: IBoardOverlaysProps) => {
  if (!board.features.agent) return null;
  return (
    <AgentErrorBoundary>
      <AgentPanel
        key={`${board.docId ?? ""}:${board.ui.agentAttempt}`}
        open={board.ui.agentOpen}
        docId={board.docId}
        context={board.derived.agentContext}
        onClose={() => board.ui.setAgentOpen(false)}
        onApply={actions => void board.applyAgentProposal(actions)}
        onRetry={() => board.ui.setAgentAttempt(value => value + 1)}
      />
    </AgentErrorBoundary>
  );
};

const ExportToast = ({ board }: IBoardOverlaysProps) => {
  if (!board.boardExport.exportError) return null;
  return (
    <div className="board-toast" role="alert">
      <span>{board.boardExport.exportError}</span>
      <button
        type="button"
        aria-label="Dismiss export error"
        onClick={() => board.boardExport.setExportError("")}
      >
        ×
      </button>
    </div>
  );
};

const VersionPanelSection = ({ board }: IBoardOverlaysProps) => {
  if (!board.features.versions) return null;
  return (
    <VersionPanel
      key={board.docId}
      open={board.ui.historyOpen}
      docId={board.docId}
      canRestore={!board.readOnly}
      onClose={() => board.ui.setHistoryOpen(false)}
      versionsApi={board.runtime?.versions}
    />
  );
};

const CommentsPaneSection = ({ board }: IBoardOverlaysProps) => {
  if (board.features.externalComments) return null;
  return (
    <CommentsPane
      open={board.ui.commentsOpen}
      threads={board.placement.placedComments}
      total={board.comments.total}
      unread={board.comments.unread}
      error={board.comments.error}
      loaded={board.comments.loaded}
      onClose={() => {
        board.ui.setCommentsOpen(false);
        board.placement.setActiveCommentId(null);
      }}
      onSelect={board.placement.focusComment}
    />
  );
};

const CommandPaletteSection = ({ board }: IBoardOverlaysProps) => {
  if (board.readOnly) return null;
  return (
    <CommandPalette
      open={board.ui.commandOpen}
      onClose={() => board.ui.setCommandOpen(false)}
      state={board.state}
      api={board.api}
      images={board.features.images}
      onSearchImages={() => board.ui.openImageSearch("image")}
      onSearchIcons={() => board.ui.openImageSearch("icon")}
    />
  );
};

const ImageSearchSection = ({ board }: IBoardOverlaysProps) => {
  if (board.readOnly || !board.features.images || !board.ui.imageSearchOpen) {
    return null;
  }
  return (
    <ImageSearchDialog
      key={board.ui.imageSearchMode}
      api={board.api}
      mode={board.ui.imageSearchMode}
      onClose={() => board.ui.setImageSearchOpen(false)}
      uploadImage={board.images.uploadImage}
      returnFocus={board.ui.imageSearchFocus}
    />
  );
};

const ShareSection = ({ board }: IBoardOverlaysProps) => {
  if (!board.features.share || !board.ui.shareOpen || !board.docId) return null;
  return (
    <ShareDialog
      key={board.docId}
      docId={board.docId}
      role={board.role}
      onClose={() => board.ui.setShareOpen(false)}
    />
  );
};

const ContextMenuSection = ({ board }: IBoardOverlaysProps) => {
  const menu = board.ui.contextMenu;
  if (board.readOnly || !menu) return null;
  return (
    <ObjectContextMenu
      state={board.state}
      api={board.api}
      at={{
        x: Math.min(menu.x, window.innerWidth - 200),
        y: Math.min(menu.y, window.innerHeight - 340),
      }}
      onClose={() => board.ui.setContextMenu(null)}
    />
  );
};

export function BoardOverlays({ board }: IBoardOverlaysProps) {
  return (
    <>
      <BoardCommentOverlays board={board} />
      <AgentPanelSection board={board} />
      <ExportToast board={board} />
      <VersionPanelSection board={board} />
      <CommentsPaneSection board={board} />
      <CommandPaletteSection board={board} />
      <ImageSearchSection board={board} />
      <ShareSection board={board} />
      <ContextMenuSection board={board} />
      <BoardCloudScreens board={board} />
    </>
  );
}
