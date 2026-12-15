import { css, live, type SlotFactory } from "@ui-sdk/core";
import { boardInteraction } from "../interaction";

import type { BoardSlotApi, BoardSlotState } from "./types";

const rootAttrs = (state: BoardSlotState) => ({
  "data-tool": state.tool,
  "data-interaction": boardInteraction(state).mode,
  "data-theme": state.theme,
  "data-connecting": state.connecting ? "" : undefined,
  "data-reconnecting": state.reconnecting ? "" : undefined,
  "data-creating": state.creating ? "" : undefined,
});

const frameAttrs = () => ({
  tabindex: "0",
  "aria-label":
    "Whiteboard canvas. Use V to select, S for a sticky, T for text, or pick a tool below.",
  style: css({
    position: "relative",
    overflow: "clip",
    "touch-action": "none",
    width: "100%",
    height: "100%",
    outline: "none",
  }),
});

const createRootSlot = <S extends object, A>(slot: SlotFactory<S, A>) =>
  slot({
    state: state => state,
    attrs: state => rootAttrs(state as unknown as BoardSlotState),
  });

const createFrameSlot = <S extends object, A>(slot: SlotFactory<S, A>) =>
  slot({
    role: "region",
    attrs: frameAttrs,
    on: {
      wheel: (event, { api }) =>
        (api as unknown as BoardSlotApi).viewport.wheel(event),
      pointerdown: (event, { el, api }) => {
        if (event.target === el) {
          (api as unknown as BoardSlotApi).framePointerDown(event, el!);
        }
      },
      pointerup: (event, { api }) => {
        if (event.pointerType !== "mouse" && event.isPrimary) {
          (api as unknown as BoardSlotApi).touch.panMode = false;
        }
      },
      pointercancel: (event, { api }) => {
        if (event.pointerType !== "mouse" && event.isPrimary) {
          (api as unknown as BoardSlotApi).touch.panMode = false;
        }
      },
      click: (event, { el, api }) => {
        if (event.target === el) {
          (api as unknown as BoardSlotApi).canvasClick(event);
        }
      },
    },
    bind: (el, { api }) => {
      const typed = api as unknown as BoardSlotApi;
      const stopPan = typed.viewport.bindPan(el);
      const onKeyDown = (event: KeyboardEvent) => typed.keyDown(event);
      window.addEventListener("keydown", onKeyDown);
      const frame = requestAnimationFrame(() => typed.mount());
      return () => {
        stopPan();
        window.removeEventListener("keydown", onKeyDown);
        cancelAnimationFrame(frame);
      };
    },
  });

const createGridSlot = <S extends object, A>(slot: SlotFactory<S, A>) =>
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
      const { x, y, zoom } = (api as unknown as BoardSlotApi).viewport.get();
      const size = 24 * zoom;
      return {
        style: `background-position:${x}px ${y}px;background-size:${size}px ${size}px`,
      };
    }),
  });

const createWorldSlot = <S extends object, A>(slot: SlotFactory<S, A>) =>
  slot({
    attrs: () => ({
      style: css({
        position: "absolute",
        left: "0",
        top: "0",
        "pointer-events": "none",
      }),
    }),
    live: live((state: S, { api }: { api: A }) => {
      const typed = state as unknown as BoardSlotState;
      const viewport = (api as unknown as BoardSlotApi).viewport;
      const { zoom } = viewport.get();
      return {
        style: `${viewport.style(typed)};--board-inv:${1 / zoom}`,
      };
    }),
  });

export const createFrameSlots = <S extends object, A>(
  slot: SlotFactory<S, A>,
) => ({
  root: createRootSlot(slot),
  frame: createFrameSlot(slot),
  grid: createGridSlot(slot),
  world: createWorldSlot(slot),
});
