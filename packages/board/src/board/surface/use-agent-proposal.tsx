import type { IAgentAction } from "@uikit/protocol";
import type { useComments } from "../comments";
import type { BoardApi } from "./board-types";

type ICommentsApi = ReturnType<typeof useComments>;

type IAgentProposalArgs = {
  api: BoardApi;
  comments: ICommentsApi;
};

export function useAgentProposal({ api, comments }: IAgentProposalArgs) {
  return async (actions: IAgentAction[]) => {
    api.applyAgentActions(
      actions.filter(action => action.type !== "add_comment"),
    );
    for (const action of actions) {
      if (action.type !== "add_comment") continue;
      try {
        await comments.create(
          action.x,
          action.y,
          action.body,
          action.objectId
            ? {
                objectId: action.objectId,
                offsetX: action.offsetX,
                offsetY: action.offsetY,
              }
            : undefined,
        );
      } catch {
        // The board changes still apply; comments can be retried.
      }
    }
  };
}
