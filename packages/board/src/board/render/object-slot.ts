import { live, type SlotFactory } from "@ui-sdk/core";
import { GRID } from "../engine/geometry";
import { touchState } from "../engine/touch-state";
import { attrsForObject } from "./object-attrs";
import type { BoardSlotApi, BoardSlotState } from "./types";

type ObjectCtx = {
  el: HTMLElement | null | undefined;
  api: BoardSlotApi;
  key: string;
  store: { get: () => BoardSlotState };
};

const lockPointer = (state: BoardSlotState, ctx: ObjectCtx) => {
  if (!state.doc.objects[ctx.key]?.locked) return false;
  if (!ctx.api.selection.isSelected(ctx.key)) ctx.api.selectObject(ctx.key);
  ctx.el?.focus({ preventScroll: true });
  return true;
};

const secondaryTouch = (event: PointerEvent, ctx: ObjectCtx) => {
  if (event.pointerType === "mouse" || event.isPrimary) return false;
  if (touchState.panMode) {
    event.preventDefault();
    ctx.api.viewport.pointerdown(event);
  }
  return true;
};

const touchTap = (event: PointerEvent, ctx: ObjectCtx) => {
  if (event.pointerType === "mouse") return false;
  touchState.panMode = false;
  const now = Date.now();
  if (
    touchState.lastTap?.id === ctx.key &&
    now - touchState.lastTap.time < 350
  ) {
    event.preventDefault();
    touchState.lastTap = null;
    ctx.api.beginEdit(ctx.key);
    return true;
  }
  touchState.lastTap = { id: ctx.key, time: now };
  return false;
};

const isSectionPress = (
  event: PointerEvent,
  state: BoardSlotState,
  key: string,
) =>
  state.doc.objects[key]?.kind === "section" &&
  event.button === 0 &&
  event.detail < 2 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey;

const sectionPointer = (
  event: PointerEvent,
  ctx: ObjectCtx,
  state: BoardSlotState,
) => {
  if (!isSectionPress(event, state, ctx.key)) return false;
  if (touchTap(event, ctx)) return true;
  ctx.el?.focus({ preventScroll: true });
  ctx.api.beginSectionMove(event, ctx.key);
  return true;
};

const modifierPointer = (event: PointerEvent, ctx: ObjectCtx) => {
  const selected = ctx.api.selection.isSelected(ctx.key);
  if (!(event.metaKey || event.ctrlKey || (event.shiftKey && !selected))) {
    return false;
  }
  ctx.api.toggleObject(ctx.key);
  return true;
};

const beginMove = (event: PointerEvent, ctx: ObjectCtx) => {
  if (!ctx.api.selection.isSelected(ctx.key)) ctx.api.selectObject(ctx.key);
  ctx.el?.focus({ preventScroll: true });
  ctx.api.move.pointerdown(event, ctx.key, ctx.el!);
};

const finishPointer = (event: PointerEvent, ctx: ObjectCtx) => {
  if (modifierPointer(event, ctx)) return;
  beginMove(event, ctx);
};

const pointerDown = (event: PointerEvent, ctx: ObjectCtx) => {
  const state = ctx.store.get();
  if (state.editing === ctx.key || state.tool !== "select") return;
  event.stopPropagation();
  if (lockPointer(state, ctx) || secondaryTouch(event, ctx)) return;
  if (touchTap(event, ctx)) return;
  if (state.selectedConnector) ctx.api.clearSelectedConnector();
  if (sectionPointer(event, ctx, state)) return;
  finishPointer(event, ctx);
};

const connectorKeys = (
  event: KeyboardEvent,
  state: BoardSlotState,
  api: BoardSlotApi,
) => {
  if (state.connecting || state.reconnecting) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (state.connecting) api.cancelConnect();
      else api.cancelReconnect();
    }
    return true;
  }
  if (
    state.selectedConnector &&
    (event.key === "Delete" || event.key === "Backspace")
  ) {
    event.preventDefault();
    event.stopPropagation();
    api.deleteConnector(state.selectedConnector);
    return true;
  }
  return false;
};

const editKeys = (
  event: KeyboardEvent,
  key: string,
  state: BoardSlotState,
  api: BoardSlotApi,
) => {
  if (event.key === "Enter" || event.key === "F2") {
    event.preventDefault();
    event.stopPropagation();
    api.beginEdit(key);
    return true;
  }
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    event.stopPropagation();
    if (!state.selected.includes(key)) api.selectObject(key);
    api.removeSelected();
    return true;
  }
  return false;
};

const arrowDelta = (key: string, step: number) => ({
  dx: key === "ArrowLeft" ? -step : key === "ArrowRight" ? step : 0,
  dy: key === "ArrowUp" ? -step : key === "ArrowDown" ? step : 0,
});

const nudgeKey = (event: KeyboardEvent, key: string, api: BoardSlotApi) => {
  if (!event.key.startsWith("Arrow")) return false;
  event.preventDefault();
  event.stopPropagation();
  const step = event.shiftKey ? GRID * 10 : GRID;
  const { dx, dy } = arrowDelta(event.key, step);
  api.nudge(key, dx, dy);
  return true;
};

const shortcutKey = (event: KeyboardEvent, key: string, api: BoardSlotApi) => {
  if (event.key === "Escape") {
    event.stopPropagation();
    api.clearSelection();
    return true;
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") {
    event.preventDefault();
    event.stopPropagation();
    api.duplicateSelection();
    return true;
  }
  return nudgeKey(event, key, api);
};

const keyDown = (event: KeyboardEvent, ctx: ObjectCtx) => {
  const state = ctx.store.get();
  if (state.editing === ctx.key) return;
  if (connectorKeys(event, state, ctx.api)) return;
  if (editKeys(event, ctx.key, state, ctx.api)) return;
  shortcutKey(event, ctx.key, ctx.api);
};

const focusIn = (ctx: ObjectCtx) => {
  if (!ctx.el) return;
  const state = ctx.store.get();
  if (!state.editing && !state.selected.includes(ctx.key)) {
    ctx.api.selectObject(ctx.key);
  }
  ctx.api.viewport.reveal(ctx.api.viewport.rectOf(ctx.el), { padding: 64 });
};

const asObjectCtx = (ctx: {
  el?: HTMLElement | null;
  api: unknown;
  key: string;
  store: { get: () => unknown };
}): ObjectCtx => ({
  el: ctx.el,
  api: ctx.api as BoardSlotApi,
  key: ctx.key,
  store: { get: () => ctx.store.get() as BoardSlotState },
});

export const createObjectSlot = <S extends object, A>(
  slot: SlotFactory<S, A>,
) =>
  slot<{ value: string }>({
    props: { value: "string" },
    attrs: (state, { key, api }) =>
      attrsForObject(
        state as unknown as BoardSlotState,
        key,
        api as unknown as BoardSlotApi,
      ),
    live: live((state, { key, api }) => {
      const typedApi = api as unknown as BoardSlotApi;
      const typedState = state as unknown as BoardSlotState;
      return {
        style: typedApi.moveStyle(typedState, key),
        "data-moving": typedApi.move.dragging(typedState, key) ? "" : undefined,
      };
    }),
    on: {
      pointerdown: (event, ctx) => pointerDown(event, asObjectCtx(ctx)),
      dblclick: (event, { api, key }) => {
        event.stopPropagation();
        (api as unknown as BoardSlotApi).beginEdit(key);
      },
      keydown: (event, ctx) => keyDown(event, asObjectCtx(ctx)),
      focusin: (_event, ctx) => focusIn(asObjectCtx(ctx)),
    },
  });
