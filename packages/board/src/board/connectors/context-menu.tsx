import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

type ContextAction = {
  label: string;
  disabled?: boolean;
  run: () => void;
};

function ContextMenuSection({
  actions,
  onClose,
}: {
  actions: ContextAction[];
  onClose: () => void;
}) {
  return (
    <>
      {actions.map(action => (
        <button
          key={action.label}
          type="button"
          disabled={action.disabled}
          onClick={() => {
            action.run();
            onClose();
          }}
        >
          {action.label}
        </button>
      ))}
    </>
  );
}

const reorderActions = (api: BoardApi, selected: boolean): ContextAction[] => [
  {
    label: "Bring forward",
    disabled: !selected,
    run: () => api.reorderSelection("forward"),
  },
  {
    label: "Bring to front",
    disabled: !selected,
    run: () => api.reorderSelection("front"),
  },
  {
    label: "Bring backward",
    disabled: !selected,
    run: () => api.reorderSelection("backward"),
  },
  {
    label: "Bring to back",
    disabled: !selected,
    run: () => api.reorderSelection("back"),
  },
];

const editActions = (api: BoardApi, selected: boolean): ContextAction[] => [
  { label: "Copy", disabled: !selected, run: () => api.copySelection() },
  { label: "Paste", disabled: !api.canPaste(), run: () => api.paste() },
  { label: "Clone", disabled: !selected, run: () => api.duplicateSelection() },
  { label: "Delete", disabled: !selected, run: () => api.removeSelected() },
];

const visibilityActions = (
  state: BoardState,
  api: BoardApi,
  selected: boolean,
): ContextAction[] => {
  const allLocked =
    selected &&
    state.selected.every(id => Boolean(state.doc.objects[id]?.locked));
  const anyHidden = Object.values(state.doc.objects).some(o => o.hidden);
  return [
    {
      label: allLocked ? "Unlock" : "Lock",
      disabled: !selected,
      run: () => api.setLocked(!allLocked),
    },
    { label: "Hide", disabled: !selected, run: () => api.setHidden(true) },
    { label: "Show hidden", disabled: !anyHidden, run: () => api.showHidden() },
  ];
};

const groupActions = (
  state: BoardState,
  api: BoardApi,
  hasGroup: boolean,
): ContextAction[] => [
  {
    label: "Group",
    disabled: state.selected.length < 2,
    run: () => api.groupSelection(),
  },
  { label: "Ungroup", disabled: !hasGroup, run: () => api.ungroupSelection() },
];

export function ObjectContextMenu({
  state,
  api,
  at,
  onClose,
}: {
  state: BoardState;
  api: BoardApi;
  at: { x: number; y: number };
  onClose: () => void;
}) {
  const selected = state.selected.length > 0;
  const hasGroup = Boolean(
    state.doc.groups?.some(group =>
      group.objectIds.some(id => state.selected.includes(id)),
    ),
  );
  return (
    <div
      className="board-context-menu"
      style={{ left: at.x, top: at.y }}
      onPointerDown={event => event.stopPropagation()}
    >
      <ContextMenuSection
        actions={reorderActions(api, selected)}
        onClose={onClose}
      />
      <hr />
      <ContextMenuSection
        actions={editActions(api, selected)}
        onClose={onClose}
      />
      <hr />
      <ContextMenuSection
        actions={visibilityActions(state, api, selected)}
        onClose={onClose}
      />
      <hr />
      <ContextMenuSection
        actions={groupActions(state, api, hasGroup)}
        onClose={onClose}
      />
    </div>
  );
}

export function GapGuides({ guides }: { guides: BoardState["gapGuides"] }) {
  if (!guides.length) return null;
  return (
    <>
      {guides.map(guide => {
        const horizontal = guide.axis === "x";
        return (
          <div
            className={`board-gap-guide board-gap-guide--${guide.axis}`}
            key={`${guide.axis}-${guide.x1}-${guide.y1}-${guide.gap}`}
            style={
              horizontal
                ? {
                    left: guide.x1,
                    top: guide.y1,
                    width: Math.max(0, guide.x2 - guide.x1),
                  }
                : {
                    left: guide.x1,
                    top: guide.y1,
                    height: Math.max(0, guide.y2 - guide.y1),
                  }
            }
          />
        );
      })}
    </>
  );
}
