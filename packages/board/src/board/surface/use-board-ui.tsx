import * as React from "react";
import type { BoardApi, BoardState } from "./board-types";

type IUiArgs = {
  api: BoardApi;
  stateRef: React.RefObject<BoardState>;
  refreshComments: () => Promise<void>;
};

const useChromeVisibility = () => {
  const [chromeHidden, setChromeHidden] = React.useState(false);
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (!(event.metaKey || event.ctrlKey) || event.key !== ".") return;
      event.preventDefault();
      setChromeHidden(hidden => !hidden);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  return { chromeHidden, setChromeHidden };
};

const useBoardPanels = () => {
  const [shareOpen, setShareOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [agentOpen, setAgentOpen] = React.useState(false);
  const [agentAttempt, setAgentAttempt] = React.useState(0);
  return {
    shareOpen,
    setShareOpen,
    historyOpen,
    setHistoryOpen,
    agentOpen,
    setAgentOpen,
    agentAttempt,
    setAgentAttempt,
  };
};

const useImageSearch = () => {
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<"image" | "icon">("image");
  const [focus, setFocus] = React.useState<HTMLElement | null>(null);
  const openSearch = (next: "image" | "icon") => {
    setFocus(
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null,
    );
    setMode(next);
    setOpen(true);
  };
  return { open, mode, focus, setOpen, openSearch };
};

const useCommentsPanel = (refreshComments: () => Promise<void>) => {
  const [commentMode, setCommentMode] = React.useState(false);
  const [commentsOpen, setCommentsOpen] = React.useState(false);
  React.useEffect(() => {
    if (!commentsOpen) return;
    void refreshComments();
  }, [commentsOpen, refreshComments]);
  React.useEffect(() => {
    if (!commentMode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCommentMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commentMode]);
  return { commentMode, setCommentMode, commentsOpen, setCommentsOpen };
};

const useContextMenuTarget = (
  api: BoardApi,
  stateRef: React.RefObject<BoardState>,
) => {
  const [contextMenu, setContextMenu] = React.useState<{
    x: number;
    y: number;
  } | null>(null);
  React.useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const host = target.closest<HTMLElement>("[data-object-id]");
      if (!host) {
        setContextMenu(null);
        return;
      }
      event.preventDefault();
      const id = host.dataset.objectId;
      if (!id) return;
      if (!stateRef.current.selected.includes(id)) api.selectObject(id);
      setContextMenu({ x: event.clientX, y: event.clientY });
    };
    window.addEventListener("contextmenu", onContextMenu);
    return () => window.removeEventListener("contextmenu", onContextMenu);
  }, [api, stateRef]);
  return { contextMenu, setContextMenu };
};

const useContextMenuDismiss = (
  contextMenu: { x: number; y: number } | null,
  setContextMenu: React.Dispatch<
    React.SetStateAction<{ x: number; y: number } | null>
  >,
) => {
  React.useEffect(() => {
    if (!contextMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".board-context-menu")) {
        return;
      }
      setContextMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [contextMenu, setContextMenu]);
};

const useCommandPalette = () => {
  const [commandOpen, setCommandOpen] = React.useState(false);
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        event.stopPropagation();
        setCommandOpen(open => !open);
        return;
      }
      if (event.key === "Escape" && commandOpen) {
        event.preventDefault();
        event.stopPropagation();
        setCommandOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [commandOpen]);
  return { commandOpen, setCommandOpen };
};

export function useBoardUi({ api, stateRef, refreshComments }: IUiArgs) {
  const chrome = useChromeVisibility();
  const panels = useBoardPanels();
  const imageSearch = useImageSearch();
  const comments = useCommentsPanel(refreshComments);
  const menu = useContextMenuTarget(api, stateRef);
  useContextMenuDismiss(menu.contextMenu, menu.setContextMenu);
  const command = useCommandPalette();
  return {
    chromeHidden: chrome.chromeHidden,
    shareOpen: panels.shareOpen,
    setShareOpen: panels.setShareOpen,
    historyOpen: panels.historyOpen,
    setHistoryOpen: panels.setHistoryOpen,
    agentOpen: panels.agentOpen,
    setAgentOpen: panels.setAgentOpen,
    agentAttempt: panels.agentAttempt,
    setAgentAttempt: panels.setAgentAttempt,
    imageSearchOpen: imageSearch.open,
    imageSearchMode: imageSearch.mode,
    imageSearchFocus: imageSearch.focus,
    openImageSearch: imageSearch.openSearch,
    setImageSearchOpen: imageSearch.setOpen,
    commentMode: comments.commentMode,
    setCommentMode: comments.setCommentMode,
    commentsOpen: comments.commentsOpen,
    setCommentsOpen: comments.setCommentsOpen,
    commandOpen: command.commandOpen,
    setCommandOpen: command.setCommandOpen,
    contextMenu: menu.contextMenu,
    setContextMenu: menu.setContextMenu,
  };
}
