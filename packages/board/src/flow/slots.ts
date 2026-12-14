import { css, live, type SlotFactory } from "@ui-sdk/core";
import { popupContent, popupTrigger } from "@ui-sdk/core";
import { KIND_LABEL, nodeOfPort, sideOfPort } from "./engine";
import { frameSlots } from "./frame-slots";
import type { IFlowSlotApi, IFlowSlotState } from "./slot-types";

const stateOf = (state: unknown) => state as IFlowSlotState;
const apiOf = (api: unknown) => api as IFlowSlotApi;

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

const nodeAttrs = (state: unknown, key: string, api: unknown) => {
  const typed = stateOf(state);
  const typedApi = apiOf(api);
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

const createNodeSlot = <S extends object, A>(slot: SlotFactory<S, A>) =>
  slot<{ value: string }>({
    props: { value: "string" },
    attrs: (state, { key, api }) => nodeAttrs(state, key, api),
    live: live((state, { key, api }) => ({
      style: apiOf(api).resize.style(stateOf(state), key),
      "data-lassoed": apiOf(api).lasso.touches(stateOf(state), key)
        ? ""
        : undefined,
    })),
    on: {
      pointerdown: (event, { el, api, key }) =>
        nodePointer(event, el, apiOf(api), key),
      keydown: (event, { api, key }) => nodeKey(event, apiOf(api), key),
      focusin: (_event, { el, api }) => {
        if (!el) return;
        const typed = apiOf(api);
        typed.viewport.reveal(typed.viewport.rectOf(el), { padding: 48 });
      },
    },
  });

const portAttrs = (_state: unknown, key: string) => ({
  "aria-hidden": "true",
  "data-node": nodeOfPort(key),
  "data-side": sideOfPort(key),
  style: css({
    position: "absolute",
    top: "50%",
    "touch-action": "none",
  }),
});

const createPortSlot = <S extends object, A>(slot: SlotFactory<S, A>) =>
  slot<{ value: string }>({
    props: { value: "string" },
    attrs: (_state, { key }) => portAttrs(_state, key),
    live: live((state, { api, key }) => ({
      "data-connect": apiOf(api).connect.role(stateOf(state), key),
    })),
    on: {
      pointerdown: (event, { el, api, key }) =>
        apiOf(api).connect.pointerdown(event, key, el!),
    },
  });

const handleAttrs = (
  state: unknown,
  props: { box: string; handle: string },
  api: unknown,
) => {
  const typed = stateOf(state);
  return {
    type: "button",
    "aria-label": `Resize ${typed.meta[props.box]?.title ?? "node"} from the ${props.handle} corner`,
    tabindex: typed.selected.includes(props.box) ? "0" : "-1",
    ...apiOf(api).resize.handleAttrs(props.handle as never),
  };
};

const createHandleSlot = <S extends object, A>(slot: SlotFactory<S, A>) =>
  slot<{ id: string; box: string; handle: string }>({
    props: { id: "id", box: "string", handle: "string" },
    attrs: (state, { props, api }) => handleAttrs(state, props, api),
    on: {
      pointerdown: (event, { el, api, props }) =>
        apiOf(api).resize.pointerdown(
          event,
          props.box,
          props.handle as never,
          el!,
        ),
      keydown: (event, { api, props }) => {
        if (
          apiOf(api).resize.keydown(event, props.box, props.handle as never)
        ) {
          event.stopPropagation();
        }
      },
    },
  });

const lassoAttrs = (state: unknown, api: unknown) => ({
  "aria-hidden": "true",
  style: `${css({
    position: "absolute",
    "pointer-events": "none",
    "border-radius": "2px",
    border: "1px solid rgba(129, 140, 248, 0.9)",
    background: "rgba(129, 140, 248, 0.12)",
  })};${apiOf(api).lasso.style(stateOf(state)) ?? "display:none"}`,
});

const createLassoSlot = <S extends object, A>(slot: SlotFactory<S, A>) =>
  slot({
    attrs: (state, { api }) => lassoAttrs(state, api),
  });

const createZoomSlot = <S extends object, A>(slot: SlotFactory<S, A>) =>
  slot({
    attrs: () => ({ "aria-hidden": "true" }),
    live: live((_state, { api }) => ({
      "data-zoom": String(Math.round(apiOf(api).viewport.get().zoom * 100)),
    })),
  });

const nodeSlots = <S extends object, A>(slot: SlotFactory<S, A>) => ({
  node: createNodeSlot(slot),
  port: createPortSlot(slot),
  handle: createHandleSlot(slot),
  lasso: createLassoSlot(slot),
  zoom: createZoomSlot(slot),
});

export const createFlowSlots = <S extends object, A>(
  slot: SlotFactory<S, A>,
) => ({
  ...frameSlots(slot),
  ...nodeSlots(slot),
  trigger: popupTrigger(slot as unknown as Parameters<typeof popupTrigger>[0]),
  content: popupContent(slot as unknown as Parameters<typeof popupContent>[0]),
});
