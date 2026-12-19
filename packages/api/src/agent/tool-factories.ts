import type { IAgentAction } from "@uikit/protocol";
import type { IAgentAttachment } from "../attachments";
import type { Context } from "@earendil-works/chord/context";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import { appOrigin, insertImageResult, searchImages } from "./tools/images";
import { generateImageResult } from "./tools/image-gen";
import { insertIconResult } from "./tools/icons";
import { startPreviewResult } from "./tools/preview";
import { shellResult } from "./tools/shell";
import { spriteSkillResult } from "./tools/sprite";
import { createBoardTools, type IBoardToolsHost } from "./board-tools";
import {
  delegateDefinition,
  editBoardDefinition,
  generateImageDefinition,
  insertIconDefinition,
  insertImageDefinition,
  searchImagesDefinition,
  shellDefinition,
  spawnDefinition,
  spriteSkillDefinition,
  startPreviewDefinition,
} from "./tool-schemas";

type ToolApi = Parameters<ToolRegistration["execute"]>[1];

export type IToolHost = IBoardToolsHost & {
  canEdit: () => boolean;
  attachments: () => readonly IAgentAttachment[];
  onImageAction: (action: IAgentAction) => void;
  propose: (args: unknown) => Awaited<ReturnType<ToolRegistration["execute"]>>;
  spawn: (
    args: unknown,
    api: ToolApi,
    context: Context,
  ) => ReturnType<ToolRegistration["execute"]>;
  delegate: (
    args: unknown,
    api: ToolApi,
    context: Context,
  ) => ReturnType<ToolRegistration["execute"]>;
};

const previewTools = (host: IToolHost): ToolRegistration[] => [
  {
    ...startPreviewDefinition,
    execute: async args =>
      startPreviewResult(host.env, host.docId(), host.canEdit(), args),
  },
  {
    ...spawnDefinition,
    execute: async (args, api, context) => host.spawn(args, api, context),
  },
  {
    ...delegateDefinition,
    execute: async (args, api, context) => host.delegate(args, api, context),
  },
];

const imageTools = (host: IToolHost): ToolRegistration[] => [
  {
    ...searchImagesDefinition,
    execute: async args => searchImages(args, appOrigin(host.env)),
  },
  {
    ...insertIconDefinition,
    execute: async args => {
      const { result, action } = await insertIconResult(
        host.env,
        host.docId(),
        host.canEdit(),
        args,
      );
      if (action) host.onImageAction(action);
      return result;
    },
  },
  {
    ...generateImageDefinition,
    execute: async args => {
      const board = await host.currentBoard();
      const { result, actions } = await generateImageResult(
        host.env,
        host.docId(),
        host.canEdit(),
        args,
        board,
        host.attachments(),
      );
      for (const action of actions) host.onImageAction(action);
      return result;
    },
  },
  {
    ...insertImageDefinition,
    execute: async args => {
      const { result, action } = await insertImageResult(
        host.env,
        host.docId(),
        host.canEdit(),
        args,
      );
      if (action) host.onImageAction(action);
      return result;
    },
  },
];

const runtimeTools = (host: IToolHost): ToolRegistration[] => [
  {
    ...shellDefinition,
    execute: async args =>
      shellResult(host.env, host.docId(), host.canEdit(), args),
  },
  {
    ...spriteSkillDefinition,
    execute: async args => spriteSkillResult(host.env, host.docId(), args),
  },
  ...imageTools(host),
];

export const createAgentTools = (host: IToolHost): ToolRegistration[] => {
  const boardTools = createBoardTools(host);
  return [
    {
      ...editBoardDefinition,
      execute: async args => host.propose(args),
    },
    ...previewTools(host),
    ...runtimeTools(host),
    // memory, recall, and board-sense tools keep their existing order.
    ...boardTools,
  ];
};
