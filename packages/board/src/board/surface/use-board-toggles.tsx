import type { useBoardUi } from "./use-board-ui";
import type { useCommentsPlacement } from "./use-comments-placement";

type IBoardUiState = ReturnType<typeof useBoardUi>;
type IPlacementState = ReturnType<typeof useCommentsPlacement>;

export function useBoardToggles(ui: IBoardUiState, placement: IPlacementState) {
  const clearActiveComment = () => placement.setActiveCommentId(null);
  const toggleComments = () => {
    ui.setCommentsOpen(open => !open);
    ui.setHistoryOpen(false);
    ui.setAgentOpen(false);
    clearActiveComment();
  };
  const toggleHistory = () => {
    ui.setHistoryOpen(open => !open);
    ui.setCommentsOpen(false);
    ui.setAgentOpen(false);
    clearActiveComment();
  };
  const toggleAgent = () => {
    ui.setAgentOpen(open => !open);
    ui.setCommentsOpen(false);
    ui.setHistoryOpen(false);
    clearActiveComment();
  };
  const toggleCommentMode = () => ui.setCommentMode(open => !open);
  const exitCommentMode = () => ui.setCommentMode(false);
  return {
    toggleComments,
    toggleHistory,
    toggleAgent,
    toggleCommentMode,
    exitCommentMode,
  };
}
