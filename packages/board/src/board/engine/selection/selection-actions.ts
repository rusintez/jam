import type { IAgentAction } from "@uikit/protocol";
import { applyAgentActionsToBoard } from "../agent/actions";
import type { IActionHelpers } from "./deps";
import { selectObjectTargets, toggleObjectTargets } from "./ops";

const selectObject = (helpers: IActionHelpers) => {
  const { host, state, setSelected } = helpers;
  return (id: string) => {
    const targets = selectObjectTargets(state(), id);
    if (targets.clearConnector) {
      host.setValue("selectedConnector", null, "select");
    }
    setSelected(targets.selected, "select");
  };
};

const toggleObject = (helpers: IActionHelpers) => {
  const { host, state, setSelected } = helpers;
  return (id: string) => {
    const targets = toggleObjectTargets(state(), id);
    if (targets.clearConnector) {
      host.setValue("selectedConnector", null, "select");
    }
    setSelected(targets.selected, "select");
  };
};

const clearSelectedConnector = (helpers: IActionHelpers) => {
  const { host, state } = helpers;
  return () => {
    if (state().selectedConnector) {
      host.setValue("selectedConnector", null, "select");
    }
  };
};

const clearSelection = (helpers: IActionHelpers) => {
  const { host, state, setSelected } = helpers;
  return () => {
    const current = state();
    if (current.selected.length) setSelected([], "clear");
    if (current.selectedConnector) {
      host.setValue("selectedConnector", null, "clear");
    }
  };
};

const applyAgentActions = (helpers: IActionHelpers) => {
  const { host, state, setDoc, setPositions, setSelected } = helpers;
  return (actions: IAgentAction[]) => {
    if (!actions.length) return;
    const current = state();
    host.pushHistory();
    const result = applyAgentActionsToBoard(current, actions, {
      objectId: host.ids.objectId,
      groupId: host.ids.groupId,
      connectorStart: host.ids.connectorStart(),
    });
    setDoc(result.doc, "agent");
    setPositions(result.positions, "agent");
    setSelected([], "agent");
    host.setValue("editing", null, "agent");
  };
};

export const createSelectionActions = (helpers: IActionHelpers) => ({
  selectObject: selectObject(helpers),
  toggleObject: toggleObject(helpers),
  clearSelectedConnector: clearSelectedConnector(helpers),
  clearSelection: clearSelection(helpers),
  applyAgentActions: applyAgentActions(helpers),
});
