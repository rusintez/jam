import { css, live, type SlotFactory } from "@ui-sdk/core";
import { boundsOf } from "../model";
import type { BoardSlotApi, BoardSlotState } from "./types";

export const createSelectionSlots = <
  S extends BoardSlotState,
  A extends BoardSlotApi,
>(
  slot: SlotFactory<S, A>,
) => ({
  selection: slot({
    present: state => state.selected.length > 0,
    attrs: state => {
      const typed = state;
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
      const typedState = state;
      const style = api.selectionMoveStyle(typedState, typedState.selected);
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
      })};${api.lasso.style(state) ?? "display:none"}`,
    }),
  }),
  zoom: slot({
    attrs: () => ({ "aria-hidden": "true" }),
    live: live((_state, { api }) => ({
      "data-zoom": String(Math.round(api.viewport.get().zoom * 100)),
    })),
  }),
});
