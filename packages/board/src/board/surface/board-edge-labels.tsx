import * as React from "react";
import { registerTouchTap } from "../engine/double-tap";
import type { IBoardSurface } from "./use-board-surface";

type IBoardEdgeLabelsProps = { board: IBoardSurface };

const BoardEdgeLabelList = ({ board }: IBoardEdgeLabelsProps) => (
  <>
    {board.state.doc.connectors.map(connector => {
      if (!connector.label || board.labels.labelEdit?.id === connector.id) {
        return null;
      }
      const mid = board.api.connectorLabelPoint(
        board.state,
        connector.id,
        connector.labelAt ?? 0.5,
      );
      if (!mid) return null;
      return (
        <div
          key={`label-${connector.id}`}
          className="board-edge-label"
          style={{ left: mid.x, top: mid.y }}
          title="Drag to reposition · Double-click to edit"
          onPointerDown={event => {
            if (
              registerTouchTap(
                board.api.touch,
                `label:${connector.id}`,
                event.pointerType,
              )
            ) {
              event.preventDefault();
              event.stopPropagation();
              board.labels.beginLabel(connector.id, connector.label ?? "");
              return;
            }
            board.api.dragConnectorLabel(connector.id, event.nativeEvent);
          }}
          onDoubleClick={event => {
            event.preventDefault();
            event.stopPropagation();
            board.labels.beginLabel(connector.id, connector.label ?? "");
          }}
        >
          {connector.label}
        </div>
      );
    })}
  </>
);

const BoardEdgeLabelEditor = ({ board }: IBoardEdgeLabelsProps) => {
  const { labelEdit, labelMid } = board.labels;
  if (!labelEdit || !labelMid) return null;
  return (
    <input
      className="board-edge-label board-edge-label-input"
      style={{ left: labelMid.x, top: labelMid.y }}
      value={labelEdit.value}
      maxLength={80}
      autoFocus
      onFocus={event => event.currentTarget.select()}
      onPointerDown={event => event.stopPropagation()}
      onChange={event =>
        board.labels.setLabelEdit(edit =>
          edit ? { ...edit, value: event.target.value } : edit,
        )
      }
      onBlur={() => {
        if (board.labels.consumeLabelCanceled()) return;
        board.labels.commitLabel();
      }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          board.labels.commitLabel();
        } else if (event.key === "Escape") {
          event.preventDefault();
          board.labels.cancelLabelEdit();
        }
      }}
    />
  );
};

export function BoardEdgeLabels({ board }: IBoardEdgeLabelsProps) {
  return (
    <>
      <BoardEdgeLabelList board={board} />
      <BoardEdgeLabelEditor board={board} />
    </>
  );
}
