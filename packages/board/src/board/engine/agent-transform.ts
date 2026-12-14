import {
  FONT_SIZES,
  fontSizeOf,
  type ColorId,
  type TextColorId,
} from "../model";
import { measureTextHeight } from "../rich-text";
import { stickyHeightForText } from "../sticky-size";
import { snap } from "./geometry";
import type { ActionOf, IAgentBuild } from "./agent-action-types";

export const deleteObject = (ctx: IAgentBuild, id: string) => {
  delete ctx.objects[id];
  delete ctx.sizes[id];
  delete ctx.positions[id];
  const index = ctx.order.indexOf(id);
  if (index !== -1) ctx.order.splice(index, 1);
};

export const resizeObject = (
  ctx: IAgentBuild,
  action: ActionOf<"resize_object">,
) => {
  const object = ctx.objects[action.objectId];
  if (!object) return;
  const width = Math.max(40, snap(action.width));
  let height = Math.max(40, snap(action.height));
  if (object.kind === "sticky") {
    height = stickyHeightForText(
      object.html,
      object.text,
      width,
      FONT_SIZES[fontSizeOf(object)].px,
      measureTextHeight,
    );
  }
  ctx.sizes[action.objectId] = { width, height };
  if (action.x !== undefined && action.y !== undefined) {
    ctx.positions[action.objectId] = { x: snap(action.x), y: snap(action.y) };
  }
  if (object.kind === "text") object.autoWidth = false;
};

export const setStyle = (ctx: IAgentBuild, action: ActionOf<"set_style">) => {
  for (const id of action.objectIds) {
    const object = ctx.objects[id];
    if (!object) continue;
    if (action.align) object.align = action.align;
    if (action.fontSize) object.fontSize = action.fontSize;
    if (action.color) {
      if (object.kind === "text") {
        object.textColor = action.color as TextColorId;
      } else if (object.kind !== "image") {
        object.color = action.color as ColorId;
      }
    }
  }
};

export const duplicateObject = (
  ctx: IAgentBuild,
  action: ActionOf<"duplicate_object">,
) => {
  const source = ctx.objects[action.objectId];
  const sourceSize = ctx.sizes[action.objectId];
  const sourcePosition = ctx.positions[action.objectId];
  if (!source || !sourceSize || !sourcePosition) return;
  const id = ctx.ids.objectId();
  ctx.objects[id] = { ...source, id };
  ctx.sizes[id] = { ...sourceSize };
  ctx.positions[id] = {
    x: snap(sourcePosition.x + (action.offsetX ?? 40)),
    y: snap(sourcePosition.y + (action.offsetY ?? 40)),
  };
  ctx.order.push(id);
};

export const groupObjects = (
  ctx: IAgentBuild,
  action: ActionOf<"group_objects">,
) => {
  const ids = action.objectIds.filter(id => ctx.objects[id]);
  if (ids.length <= 1) return;
  const index = ctx.groups.findIndex(group =>
    group.objectIds.some(id => ids.includes(id)),
  );
  if (index !== -1) ctx.groups.splice(index, 1);
  ctx.groups.push({ id: ctx.ids.groupId(), objectIds: ids });
};

export const ungroupObjects = (
  ctx: IAgentBuild,
  action: ActionOf<"ungroup_objects">,
) => {
  for (let i = ctx.groups.length - 1; i >= 0; i -= 1) {
    if (ctx.groups[i].objectIds.some(id => action.objectIds.includes(id))) {
      ctx.groups.splice(i, 1);
    }
  }
};

export const reorderObject = (
  ctx: IAgentBuild,
  action: ActionOf<"reorder_object">,
) => {
  const index = ctx.order.indexOf(action.objectId);
  if (index === -1) return;
  ctx.order.splice(index, 1);
  if (action.direction === "front") ctx.order.push(action.objectId);
  else if (action.direction === "back") ctx.order.unshift(action.objectId);
  else if (action.direction === "forward") {
    ctx.order.splice(Math.min(ctx.order.length, index + 1), 0, action.objectId);
  } else {
    ctx.order.splice(Math.max(0, index - 1), 0, action.objectId);
  }
};

export const updateConnector = (
  ctx: IAgentBuild,
  action: ActionOf<"update_connector">,
) => {
  const index = ctx.connectors.findIndex(c => c.id === action.connectorId);
  if (index === -1) return;
  const current = ctx.connectors[index];
  ctx.connectors[index] = {
    ...current,
    label: action.label ?? current.label,
    join: action.join ?? current.join,
    start: action.start ?? current.start,
    end: action.end ?? current.end,
  };
};

export const deleteConnector = (
  ctx: IAgentBuild,
  action: ActionOf<"delete_connector">,
) => {
  const index = ctx.connectors.findIndex(c => c.id === action.connectorId);
  if (index !== -1) ctx.connectors.splice(index, 1);
};
