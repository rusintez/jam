import { css, live, type SlotFactory } from "@ui-sdk/core";
import { boundsOf } from "../model";
import type { BoardSlotApi, BoardSlotState } from "./types";

export const createSelectionSlots = <S extends object, A>(
  slot: SlotFactory<S, A>,
) => ({
  selection: slot({
    present: state => (state as unknown as BoardSlotState).selected.length > 0,
    attrs: state => {
      const typed = state as unknown as BoardSlotState;
      const bounds = boundsOf(typed.selected, typed.doc, typed.positions);
      if (!bounds) return {};
      return {
        style: css({
          position: "absolute",
          left: `${bounds.x}px`,
          top: `${bounds.y}px`,
          width: `${bounds.width}px`,
          height: `${bounds.height}px`,
        }),
      };
    },
    live: live((state, { api }) => {
      const typedState = state as unknown as BoardSlotState;
      const style = (api as unknown as BoardSlotApi).selectionMoveStyle(
        typedState,
        typedState.selected,
      );
      return style ? { style } : {};
    }),
  }),
  lasso: slot({
    attrs: (state, { api }) => ({
      "aria-hidden": "true",
      style: `${css({
        position: "absolute",
        "pointer-events": "none",
        border: "1px solid #6d5efc",
        background: "rgba(109, 94, 252, 0.08)",
        "border-radius": "2px",
      })};${(api as unknown as BoardSlotApi).lasso.style(state as unknown as BoardSlotState) ?? "display:none"}`,
    }),
  }),
  zoom: slot({
    attrs: () => ({ "aria-hidden": "true" }),
    live: live((_state, { api }) => ({
      "data-zoom": String(
        Math.round((api as unknown as BoardSlotApi).viewport.get().zoom * 100),
      ),
    })),
  }),
});
