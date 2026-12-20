import * as React from "react";
import { boardFeatures } from "../app-types";
import { useComments } from "../comments";
import type { IBoardSurfaceProps } from "./board-types";
import { useAgentProposal } from "./use-agent-proposal";
import { useBoardDerived } from "./use-board-derived";
import { useBoardExport } from "./export/use-board-export";
import { useBoardImages } from "./use-board-images";
import { useBoardInteractions } from "./use-board-interactions";
import { useBoardLabels } from "./use-board-labels";
import { useBoardToggles } from "./use-board-toggles";
import { useBoardUi } from "./use-board-ui";
import { useCloudSync } from "./cloud/use-cloud-sync";
import { useCommentsPlacement } from "./use-comments-placement";
import { usePresence } from "./use-presence";

export type IBoardSurface = ReturnType<typeof useBoardSurface>;

const useSurfaceCore = (props: IBoardSurfaceProps) => {
  const { state, api, docId, cloud, role, user, runtime } = props;
  const features = boardFeatures(runtime);
  const stateRef = React.useRef(state);
  React.useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const readOnly = role === "viewer";
  const canComment = Boolean(docId && user && features.comments);
  const comments = useComments(docId, canComment, runtime?.comments);
  const ui = useBoardUi({
    api,
    stateRef,
    refreshComments: comments.refresh,
  });
  const placement = useCommentsPlacement({
    api,
    state,
    comments,
    commentsOpen: ui.commentsOpen,
    initialCommentId: runtime?.initialCommentId,
  });
  const images = useBoardImages({ api, cloud, docId, readOnly });
  useBoardInteractions({ api, state });
  const boardExport = useBoardExport({ api, state, cloud, docId, readOnly });
  return {
    ...props,
    features,
    stateRef,
    readOnly,
    canComment,
    comments,
    ui,
    placement,
    images,
    boardExport,
  };
};

type ISurfaceCore = ReturnType<typeof useSurfaceCore>;

const useSurfaceCollaboration = (core: ISurfaceCore) => {
  const { state, api, cloud, docId, stateRef, ui, comments } = core;
  const cloudSync = useCloudSync({
    api,
    cloud,
    docId,
    state,
    stateRef,
    onSaved: core.boardExport.queueThumbnail,
  });
  const presence = usePresence({
    api,
    cloud,
    docId,
    chromeHidden: ui.chromeHidden,
    stateRef,
    editing: state.editing,
    cloudState: cloudSync.cloudState,
  });
  const labels = useBoardLabels({ api, state });
  const derived = useBoardDerived({
    state,
    api,
    presence: presence.presence,
    cursors: presence.cursors,
  });
  const toggles = useBoardToggles(ui, core.placement);
  const applyAgentProposal = useAgentProposal({ api, comments });
  return {
    cloudSync,
    presence,
    labels,
    derived,
    toggles,
    applyAgentProposal,
  };
};

export function useBoardSurface(props: IBoardSurfaceProps) {
  const core = useSurfaceCore(props);
  const collaboration = useSurfaceCollaboration(core);
  return { ...core, ...collaboration };
}
