import type { ConnectorSide, ObjectKind } from "../model";

export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export type ConnectDraft = {
  fromId: string;
  fromSide: ConnectorSide;
  x: number;
  y: number;
  targetId: string | null;
  targetSide: ConnectorSide | null;
};

export type CreateDraft = {
  kind: ObjectKind;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Box = { x: number; y: number; width: number; height: number };

export type GapGuide = {
  axis: "x" | "y";
  gap: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type GapCandidate = GapGuide & {
  before: Box;
  after: Box;
};

export type ConnectDrop = {
  fromId: string;
  fromSide: ConnectorSide;
  x: number;
  y: number;
};

export type ReconnectDraft = {
  id: string;
  end: "from" | "to";
  x: number;
  y: number;
  targetId: string | null;
  targetSide: ConnectorSide | null;
};
