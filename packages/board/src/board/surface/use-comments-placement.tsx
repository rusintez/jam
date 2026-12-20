import * as React from "react";
import type { CommentThread } from "../comments";
import type { BoardApi, BoardState } from "./board-types";
import {
  commentDraftAt,
  commentFocusPan,
  placeCommentThreads,
  type ICommentDraft,
} from "./comments-placement";

type ICommentsPlacementArgs = {
  api: BoardApi;
  state: BoardState;
  comments: {
    threads: CommentThread[];
    loaded?: boolean;
    markRead: (id: string) => Promise<void>;
  };
  commentsOpen: boolean;
  initialCommentId?: string;
};

const useCommentPlacementState = (
  state: BoardState,
  comments: ICommentsPlacementArgs["comments"],
) => {
  const [activeCommentId, setActiveCommentId] = React.useState<string | null>(
    null,
  );
  const [commentDraft, setCommentDraft] = React.useState<ICommentDraft | null>(
    null,
  );
  const placedComments = React.useMemo(
    () => placeCommentThreads(comments.threads, state.positions),
    [comments.threads, state.positions],
  );
  const activeComment =
    placedComments.find(thread => thread.id === activeCommentId) ?? null;
  return {
    activeComment,
    activeCommentId,
    commentDraft,
    placedComments,
    setActiveCommentId,
    setCommentDraft,
  };
};

const useCommentPlacementActions = (
  props: ICommentsPlacementArgs & {
    placedComments: CommentThread[];
    setActiveCommentId: React.Dispatch<React.SetStateAction<string | null>>;
    setCommentDraft: React.Dispatch<React.SetStateAction<ICommentDraft | null>>;
  },
) => {
  const {
    api,
    state,
    comments,
    commentsOpen,
    placedComments,
    setActiveCommentId,
    setCommentDraft,
  } = props;
  const focusComment = (id: string) => {
    void comments.markRead(id);
    const thread = placedComments.find(item => item.id === id);
    setActiveCommentId(id);
    if (!thread) return;
    const screen = api.viewport.toScreen({ x: thread.x, y: thread.y });
    const { dx, dy } = commentFocusPan({
      screen,
      commentsOpen,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
    if (dx || dy) api.viewport.panBy(dx, dy);
  };
  const startComment = (clientX: number, clientY: number) => {
    const point = api.viewport.toCanvas(clientX, clientY);
    setCommentDraft(
      commentDraftAt(point, {
        order: state.doc.order,
        positions: state.positions,
        sizes: state.doc.sizes,
      }),
    );
  };
  return { focusComment, startComment };
};

export function useCommentsPlacement(props: ICommentsPlacementArgs) {
  const state = useCommentPlacementState(props.state, props.comments);
  const actions = useCommentPlacementActions({
    ...props,
    placedComments: state.placedComments,
    setActiveCommentId: state.setActiveCommentId,
    setCommentDraft: state.setCommentDraft,
  });
  const focused = React.useRef<string | null>(null);
  React.useEffect(() => {
    const id = props.initialCommentId;
    if (!id || !props.comments.loaded || focused.current === id) return;
    if (!props.comments.threads.some(thread => thread.id === id)) return;
    focused.current = id;
    actions.focusComment(id);
  }, [actions, props.comments, props.initialCommentId]);
  return { ...state, ...actions };
}
