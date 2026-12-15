import { createActionHelpers, type IActionHost } from "./deps";
import { createDeleteArrangeActions } from "./delete-arrange";
import { createSelectionActions } from "./selection-actions";
import { createStyleActions } from "./style-actions";

export type { IActionHost, IActionState } from "./deps";

export const createBoardActions = (host: IActionHost) => {
  const helpers = createActionHelpers(host);
  return {
    ...createDeleteArrangeActions(helpers),
    ...createStyleActions(helpers),
    ...createSelectionActions(helpers),
  };
};
