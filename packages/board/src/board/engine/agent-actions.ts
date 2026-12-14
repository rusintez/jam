import type { IAgentAction } from "@uikit/protocol";
import {
  addCodeAction,
  addConnector,
  addImage,
  addShape,
  addSticky,
  addTextAction,
  updateText,
} from "./agent-add";
import {
  deleteConnector,
  deleteObject,
  duplicateObject,
  groupObjects,
  reorderObject,
  resizeObject,
  setStyle,
  ungroupObjects,
  updateConnector,
} from "./agent-transform";
import type {
  ActionOf,
  IAgentBuild,
  IAgentIds,
  IAgentState,
} from "./agent-action-types";
import { snap } from "./geometry";

const handlers: {
  [K in IAgentAction["type"]]: (ctx: IAgentBuild, action: ActionOf<K>) => void;
} = {
  add_sticky: addSticky,
  add_shape: addShape,
  update_text: updateText,
  move_object: (ctx, action) => {
    if (ctx.positions[action.objectId]) {
      ctx.positions[action.objectId] = { x: snap(action.x), y: snap(action.y) };
    }
  },
  delete_object: (ctx, action) => deleteObject(ctx, action.objectId),
  add_image: addImage,
  add_text: addTextAction,
  add_code_block: addCodeAction,
  resize_object: resizeObject,
  set_style: setStyle,
  duplicate_object: duplicateObject,
  group_objects: groupObjects,
  ungroup_objects: ungroupObjects,
  reorder_object: reorderObject,
  set_title: (ctx, action) => {
    ctx.title = action.title;
  },
  update_connector: updateConnector,
  delete_connector: deleteConnector,
  add_connector: addConnector,
  add_comment: () => undefined,
};

const applyOne = (ctx: IAgentBuild, action: IAgentAction) => {
  const handler = handlers[action.type] as (
    ctx: IAgentBuild,
    action: IAgentAction,
  ) => void;
  handler(ctx, action);
};

export const applyAgentActionsToBoard = (
  state: IAgentState,
  actions: IAgentAction[],
  ids: IAgentIds,
) => {
  const ctx: IAgentBuild = {
    objects: { ...state.doc.objects },
    sizes: { ...state.doc.sizes },
    positions: { ...state.positions },
    order: [...state.doc.order],
    connectors: [...state.doc.connectors],
    groups: [...(state.doc.groups ?? [])],
    title: state.doc.title,
    connectorCounter: ids.connectorStart,
    ids,
  };
  for (const action of actions) applyOne(ctx, action);
  const objects = ctx.objects;
  return {
    doc: {
      ...state.doc,
      title: ctx.title,
      objects,
      sizes: ctx.sizes,
      order: ctx.order,
      groups: ctx.groups,
      connectors: ctx.connectors.filter(
        connector =>
          objects[connector.from.objectId] && objects[connector.to.objectId],
      ),
    },
    positions: ctx.positions,
  };
};
