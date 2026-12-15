import type { MoveDraft } from "@ui-sdk/core";
import type {
  BoardDoc,
  Connector,
  ConnectorStyle,
  Point,
  Tool,
} from "../../model";
import type { ConnectDrop } from "../types";
import type { createBoardIds } from "../ids";
import type { BoxOf, IConnectorState } from "./geometry";

export type IConnectorInteractionState = IConnectorState & {
  viewport: { zoom: number };
  selected: string[];
  selectedConnector: string | null;
  editing: string | null;
  connectDrop: ConnectDrop | null;
  pathSnap: { axis: "x" | "y"; value: number } | null;
  tool: Tool;
};

export type IConnectorHost = {
  getState: () => IConnectorInteractionState;
  setValue: (key: string, value: unknown, reason: string) => void;
  pushHistory: () => void;
  ids: Pick<ReturnType<typeof createBoardIds>, "objectId" | "connectorId">;
  toCanvas: (clientX: number, clientY: number) => Point;
  boxOf: BoxOf;
};

export type { BoardDoc, Connector, ConnectorStyle, MoveDraft };
