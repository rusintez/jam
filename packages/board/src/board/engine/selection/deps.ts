import type { BoardDoc, Point } from "../../model";
import type { createBoardClipboard } from "../clipboard";
import type { createBoardIds } from "../ids";

export type IActionState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
  selectedConnector: string | null;
  editing: string | null;
  theme: "light" | "dark";
};

export type IActionHost = {
  getState: () => IActionState;
  setValue: (key: string, value: unknown, reason: string) => void;
  pushHistory: () => void;
  ids: Pick<
    ReturnType<typeof createBoardIds>,
    "objectId" | "groupId" | "connectorStart"
  >;
  clipboard: ReturnType<typeof createBoardClipboard>;
  center: () => Point;
};

export type IActionHelpers = {
  host: IActionHost;
  state: () => IActionState;
  setDoc: (doc: BoardDoc, reason: string) => void;
  setPositions: (positions: Record<string, Point>, reason: string) => void;
  setSelected: (selected: string[], reason: string) => void;
};

export const createActionHelpers = (host: IActionHost): IActionHelpers => ({
  host,
  state: () => host.getState(),
  setDoc: (doc, reason) => host.setValue("doc", doc, reason),
  setPositions: (positions, reason) =>
    host.setValue("positions", positions, reason),
  setSelected: (selected, reason) =>
    host.setValue("selected", selected, reason),
});
