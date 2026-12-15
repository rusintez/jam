import { css, live, type SlotFactory } from "@ui-sdk/core";
import { popupContent, popupTrigger } from "@ui-sdk/core";
import { KIND_LABEL, nodeOfPort, sideOfPort } from "./engine";
import { frameSlots } from "./frame-slots";
import type { IFlowSlotApi, IFlowSlotState } from "./slot-types";

const nodePointer = (
  event: PointerEvent,
  el: HTMLElement | null | undefined,
  api: IFlowSlotApi,
  key: string,
) => {
  if (event.button !== 0) return;
  const details = { reason: "node-press", event };
  if (event.shiftKey) {
    api.selection.extend(key, {
      ...details,
      from: api.selection.anchor() ?? undefined,
    });
  } else if (event.metaKey || event.ctrlKey) {
    api.selection.toggle(key, details);
  } else if (!api.selection.isSelected(key)) {
    api.selection.choose(key, details);
  }
  el?.focus({ preventScroll: true });
  api.resize.pointerdown(event, key, "move", el!);
};

const nodeKey = (event: KeyboardEvent, api: IFlowSlotApi, key: string) => {
  if (api.connect.keydown(event)) {
    event.stopPropagation();
    return;
  }
  if (api.resize.keydown(event, key, "move")) {
    event.stopPropagation();
    return;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    event.stopPropagation();
    api.startConnection(key);
    return;
  }
  if (event.key === " ") {
    event.preventDefault();
    event.stopPropagation();
    api.selection.toggle(key, { reason: "node-press", event });
    return;
  }
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    event.stopPropagation();
    api.removeSelected();
    return;
  }
  if (event.key === "Escape") {
    event.stopPropagation();
    api.clearSelection();
  }
};

const nodeAttrs = (
  typed: IFlowSlotState,
  key: string,
  typedApi: IFlowSlotApi,
) => {
  return {
    style: typedApi.resize.boxStyle(typed, key),
    tabindex: "0",
    "data-selected": typed.selected.includes(key) ? "" : undefined,
    "data-kind": typed.meta[key]?.kind,
    "aria-label": typed.meta[key]
      ? `${typed.meta[key].title}, ${KIND_LABEL[typed.meta[key].kind]} node`
      : "Flow node",
  };
};

const createNodeSlot = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) =>
  slot<{ value: string }>({
    props: { value: "string" },
    attrs: (state, { key, api }) => nodeAttrs(state, key, api),
    live: live((state, { key, api }) => ({
      style: api.resize.style(state, key),
      "data-lassoed": api.lasso.touches(state, key) ? "" : undefined,
    })),
    on: {
      pointerdown: (event, { el, api, key }) =>
        nodePointer(event, el, api, key),
      keydown: (event, { api, key }) => nodeKey(event, api, key),
      focusin: (_event, { el, api }) => {
        if (!el) return;
        const typed = api;
        typed.viewport.reveal(typed.viewport.rectOf(el), { padding: 48 });
      },
    },
  });

const portAttrs = (_state: IFlowSlotState, key: string) => ({
  "aria-hidden": "true",
  "data-node": nodeOfPort(key),
  "data-side": sideOfPort(key),
  style: css({
    position: "absolute",
    top: "50%",
    "touch-action": "none",
  }),
});

const createPortSlot = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) =>
  slot<{ value: string }>({
    props: { value: "string" },
    attrs: (_state, { key }) => portAttrs(_state, key),
    live: live((state, { api, key }) => ({
      "data-connect": api.connect.role(state, key),
    })),
    on: {
      pointerdown: (event, { el, api, key }) =>
        api.connect.pointerdown(event, key, el!),
    },
  });

const handleAttrs = (
  typed: IFlowSlotState,
  props: { box: string; handle: string },
  typedApi: IFlowSlotApi,
) => {
  return {
    type: "button",
    "aria-label": `Resize ${typed.meta[props.box]?.title ?? "node"} from the ${props.handle} corner`,
    tabindex: typed.selected.includes(props.box) ? "0" : "-1",
    ...typedApi.resize.handleAttrs(props.handle as never),
  };
};

const createHandleSlot = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) =>
  slot<{ id: string; box: string; handle: string }>({
    props: { id: "id", box: "string", handle: "string" },
    attrs: (state, { props, api }) => handleAttrs(state, props, api),
    on: {
      pointerdown: (event, { el, api, props }) =>
        api.resize.pointerdown(event, props.box, props.handle as never, el!),
      keydown: (event, { api, props }) => {
        if (api.resize.keydown(event, props.box, props.handle as never)) {
          event.stopPropagation();
        }
      },
    },
  });

const lassoAttrs = (state: IFlowSlotState, api: IFlowSlotApi) => ({
  "aria-hidden": "true",
  style: `${css({
    position: "absolute",
    "pointer-events": "none",
    "border-radius": "2px",
    border: "1px solid rgba(129, 140, 248, 0.9)",
    background: "rgba(129, 140, 248, 0.12)",
  })};${api.lasso.style(state) ?? "display:none"}`,
});

const createLassoSlot = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) =>
  slot({
    attrs: (state, { api }) => lassoAttrs(state, api),
  });

const createZoomSlot = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) =>
  slot({
    attrs: () => ({ "aria-hidden": "true" }),
    live: live((_state, { api }) => ({
      "data-zoom": String(Math.round(api.viewport.get().zoom * 100)),
    })),
  });

const nodeSlots = <S extends IFlowSlotState, A extends IFlowSlotApi>(
  slot: SlotFactory<S, A>,
) => ({
  node: createNodeSlot(slot),
  port: createPortSlot(slot),
  handle: createHandleSlot(slot),
  lasso: createLassoSlot(slot),
  zoom: createZoomSlot(slot),
});

export const createFlowSlots = <
  S extends IFlowSlotState,
  A extends IFlowSlotApi,
>(
  slot: SlotFactory<S, A>,
) => ({
  ...frameSlots(slot),
  ...nodeSlots(slot),
  trigger: popupTrigger(slot as unknown as Parameters<typeof popupTrigger>[0]),
  content: popupContent(slot as unknown as Parameters<typeof popupContent>[0]),
});
