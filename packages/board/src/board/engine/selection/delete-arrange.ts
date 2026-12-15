import { arrangePositions, type ArrangeMode } from "../../arrange";
import type { IActionHelpers } from "./deps";
import {
  deleteObjectsPatch,
  groupSelectionDoc,
  reorderSelectionDoc,
  ungroupSelectionDoc,
} from "./ops";

const removeObject = (helpers: IActionHelpers) => {
  const { host, state, setDoc, setPositions, setSelected } = helpers;
  return (id: string, recordHistory = true) => {
    const current = state();
    if (!current.doc.objects[id]) return;
    if (recordHistory) host.pushHistory();
    const patch = deleteObjectsPatch(current.doc, current.positions, [id]);
    if (!patch) return;
    setDoc(patch.doc, "delete");
    setPositions(patch.positions, "delete");
    setSelected(
      current.selected.filter(key => key !== id),
      "delete",
    );
    host.setValue(
      "editing",
      current.editing === id ? null : current.editing,
      "delete",
    );
    if (current.selectedConnector) {
      host.setValue("selectedConnector", null, "delete");
    }
  };
};

const removeSelected = (helpers: IActionHelpers) => {
  const { host, state, setDoc, setPositions, setSelected } = helpers;
  return () => {
    const current = state();
    const ids = current.selected.filter(id => !current.doc.objects[id]?.locked);
    const patch = deleteObjectsPatch(current.doc, current.positions, ids);
    if (!patch) return;
    host.pushHistory();
    setDoc(patch.doc, "delete");
    setPositions(patch.positions, "delete");
    setSelected([], "delete");
    host.setValue("selectedConnector", null, "delete");
    host.setValue("editing", null, "delete");
  };
};

const groupSelection = (helpers: IActionHelpers) => {
  const { host, state, setDoc } = helpers;
  return () => {
    const current = state();
    const doc = groupSelectionDoc(
      current.doc,
      current.selected,
      host.ids.groupId(),
    );
    if (!doc) return;
    host.pushHistory();
    setDoc(doc, "group");
  };
};

const ungroupSelection = (helpers: IActionHelpers) => {
  const { host, state, setDoc } = helpers;
  return () => {
    const doc = ungroupSelectionDoc(state().doc, state().selected);
    if (!doc) return;
    host.pushHistory();
    setDoc(doc, "ungroup");
  };
};

const reorderSelection = (helpers: IActionHelpers) => {
  const { host, state, setDoc } = helpers;
  return (direction: "forward" | "front" | "backward" | "back") => {
    const current = state();
    const doc = reorderSelectionDoc(current.doc, current.selected, direction);
    if (!doc) return;
    host.pushHistory();
    setDoc(doc, "reorder");
  };
};

const duplicateSelection = (helpers: IActionHelpers) => {
  const { host, state, setDoc, setPositions, setSelected } = helpers;
  return () => {
    const current = state();
    if (!current.selected.length) return;
    host.pushHistory();
    const result = host.clipboard.duplicate(current, host.ids.objectId);
    if (!result) return;
    setDoc(result.doc, "duplicate");
    setPositions(result.positions, "duplicate");
    setSelected(result.selected, "duplicate");
    host.setValue("editing", null, "duplicate");
  };
};

const paste = (helpers: IActionHelpers) => {
  const { host, state, setDoc, setPositions, setSelected } = helpers;
  return () => {
    const result = host.clipboard.paste(
      state(),
      host.center(),
      host.ids.objectId,
    );
    if (!result) return;
    host.pushHistory();
    setDoc(result.doc, "paste");
    setPositions(result.positions, "paste");
    setSelected(result.selected, "paste");
    host.setValue("editing", null, "paste");
  };
};

const arrangeSelection = (helpers: IActionHelpers) => {
  const { host, state, setPositions } = helpers;
  return (mode: ArrangeMode) => {
    const current = state();
    const positions = arrangePositions(
      current.selected,
      current.doc,
      current.positions,
      mode,
    );
    if (!positions) return;
    host.pushHistory();
    setPositions(positions, "arrange");
  };
};

export const createDeleteArrangeActions = (helpers: IActionHelpers) => {
  const { host, state } = helpers;
  return {
    removeObject: removeObject(helpers),
    removeSelected: removeSelected(helpers),
    groupSelection: groupSelection(helpers),
    ungroupSelection: ungroupSelection(helpers),
    reorderSelection: reorderSelection(helpers),
    duplicateSelection: duplicateSelection(helpers),
    copySelection: () => host.clipboard.copy(state()),
    paste: paste(helpers),
    canPaste: () => host.clipboard.canPaste(),
    clearClipboard: () => host.clipboard.clear(),
    arrangeSelection: arrangeSelection(helpers),
  };
};
