import { css, live, type SlotFactory } from "@ui-sdk/core";
import type { IFlowSlotApi, IFlowSlotState } from "./slot-types";

const createRootSlot = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) =>
  slot({
    state: state => state,
    attrs: () => ({ "data-flow": "" }),
  });

const frameAttrs = () => ({
  tabindex: "0",
  "aria-label":
    "Flow canvas. Drag to select, space-drag to pan, scroll to pan, control-scroll to zoom.",
  style: css({
    position: "relative",
    overflow: "clip",
    "touch-action": "none",
    width: "100%",
    height: "100%",
    outline: "none",
  }),
});

const frameKey = (event: KeyboardEvent, api: IFlowSlotApi) => {
  if (api.connect.keydown(event)) return;
  if (event.key === "Escape") {
    api.clearSelection();
    return;
  }
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    api.removeSelected();
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
    event.preventDefault();
    api.selection.toggleAll({ reason: "select-all", event });
    return;
  }
  api.viewport.keydown(event);
};

const createFrameSlot = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) =>
  slot({
    role: "region",
    attrs: frameAttrs,
    on: {
      wheel: (event, { api }) => api.viewport.wheel(event),
      pointerdown: (event, { el, api }) => {
        if (event.target === el && event.button === 0) {
          api.lasso.pointerdown(event, el!);
        }
      },
      keydown: (event, { api }) => frameKey(event, api),
      click: (event, { el, api }) => {
        if (event.target === el) api.clearSelection();
      },
    },
    bind: (el, { api }) => {
      const typed = api;
      const stopPan = typed.viewport.bindPan(el);
      const frame = requestAnimationFrame(() => typed.fitAll());
      return () => {
        stopPan();
        cancelAnimationFrame(frame);
      };
    },
  });

const createGridSlot = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) =>
  slot({
    attrs: () => ({
      "aria-hidden": "true",
      style: css({
        position: "absolute",
        inset: "0",
        "pointer-events": "none",
      }),
    }),
    live: live((_state, { api }) => {
      const { x, y, zoom } = api.viewport.get();
      const size = 24 * zoom;
      return {
        style: `background-position:${x}px ${y}px;background-size:${size}px ${size}px`,
      };
    }),
  });

const worldAttrs = () => ({
  style: css({
    position: "absolute",
    left: "0",
    top: "0",
    "pointer-events": "none",
  }),
});

const createWorldSlot = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) =>
  slot({
    attrs: worldAttrs,
    live: live((state, { api }) => ({
      style: api.viewport.style(state),
    })),
  });

export const frameSlots = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) => ({
  root: createRootSlot(slot),
  frame: createFrameSlot(slot),
  grid: createGridSlot(slot),
  world: createWorldSlot(slot),
});
