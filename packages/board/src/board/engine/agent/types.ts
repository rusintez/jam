import type { IAgentAction } from "@uikit/protocol";
import type {
  BoardDoc,
  BoardGroup,
  BoardObject,
  Connector,
  Point,
  Size,
} from "../../model";

export type IAgentState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
};

export type IAgentIds = {
  objectId: () => string;
  groupId: () => string;
  connectorStart: number;
};

export type IAgentBuild = {
  objects: Record<string, BoardObject>;
  sizes: Record<string, Size>;
  positions: Record<string, Point>;
  order: string[];
  connectors: Connector[];
  groups: BoardGroup[];
  title: string;
  connectorCounter: number;
  ids: IAgentIds;
};

export type ActionOf<T extends IAgentAction["type"]> = Extract<
  IAgentAction,
  { type: T }
>;
