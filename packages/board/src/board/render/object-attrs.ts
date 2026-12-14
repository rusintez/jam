import { css } from "@ui-sdk/core";
import { COLORS, KIND_LABEL } from "../model";
import type { BoardSlotApi, BoardSlotState } from "./types";

type BoardObject = BoardSlotState["doc"]["objects"][string];

const styleForObject = (
  position: { x: number; y: number },
  size: { width: number; height: number },
  object: BoardObject,
) => {
  const color = COLORS[object.color] ?? COLORS["shape-white"];
  return css({
    position: "absolute",
    left: `${position.x}px`,
    top: `${position.y}px`,
    width: `${size.width}px`,
    height: `${size.height}px`,
    "--fill": color.fill,
    "--ink": color.ink,
    "--shape-border": color.border ?? "transparent",
  });
};

const kindFlags = (key: string, object: BoardObject) => ({
  "data-object-id": key,
  "data-kind": object.kind,
  "data-icon": object.html?.includes('data-icon="true"') ? "" : undefined,
  "data-color": object.color,
  "data-text-color": object.kind === "text" ? object.textColor : undefined,
  "data-auto-width":
    object.kind === "text" && object.autoWidth ? "" : undefined,
});

const connectTargetFlag = (state: BoardSlotState, key: string) =>
  state.connecting?.targetId === key || state.reconnecting?.targetId === key
    ? ""
    : undefined;

const selectFlags = (
  state: BoardSlotState,
  key: string,
  object: BoardObject,
) => ({
  "data-connect-target": connectTargetFlag(state, key),
  "data-selected": state.selected.includes(key) ? "" : undefined,
  "data-editing": state.editing === key ? "" : undefined,
  "data-locked": object.locked ? "" : undefined,
  "data-hidden": object.hidden ? "" : undefined,
});

const labelForObject = (object: BoardObject) =>
  `${KIND_LABEL[object.kind]}${
    object.text.trim() ? `: ${object.text.trim().slice(0, 80)}` : ""
  }`;

export const attrsForObject = (
  state: BoardSlotState,
  key: string,
  api: BoardSlotApi,
) => {
  const position = state.positions[key];
  const size = state.doc.sizes[key];
  const object = state.doc.objects[key];
  if (!position || !size || !object) return {};
  return {
    style: styleForObject(position, size, object),
    tabindex: "0",
    ...kindFlags(key, object),
    ...selectFlags(state, key, object),
    "data-lassoed": api.lasso.touches(state, key) ? "" : undefined,
    "aria-label": labelForObject(object),
  };
};
