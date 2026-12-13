import * as React from "react";
import type { BoardApi, BoardState } from "./board-types";

type ILabelArgs = {
  api: BoardApi;
  state: BoardState;
};

type ILabelEdit = {
  id: string;
  value: string;
};

export function useBoardLabels({ api, state }: ILabelArgs) {
  const [labelEdit, setLabelEdit] = React.useState<ILabelEdit | null>(null);
  const labelCanceled = React.useRef(false);
  const labelMid = labelEdit
    ? api.connectorLabelPoint(
        state,
        labelEdit.id,
        state.doc.connectors.find(item => item.id === labelEdit.id)?.labelAt ??
          0.5,
      )
    : null;
  const commitLabel = () => {
    if (!labelEdit) return;
    api.setConnectorLabel(labelEdit.id, labelEdit.value);
    setLabelEdit(null);
  };
  const beginLabel = (id: string, value: string) => {
    labelCanceled.current = false;
    setLabelEdit({ id, value });
  };
  const consumeLabelCanceled = () => {
    if (!labelCanceled.current) return false;
    labelCanceled.current = false;
    return true;
  };
  const cancelLabelEdit = () => {
    labelCanceled.current = true;
    setLabelEdit(null);
  };
  return {
    labelEdit,
    labelMid,
    setLabelEdit,
    beginLabel,
    commitLabel,
    consumeLabelCanceled,
    cancelLabelEdit,
  };
}
