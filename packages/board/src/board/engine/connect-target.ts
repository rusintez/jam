import {
  DEFAULT_SIZE,
  colorForKind,
  type BoardDoc,
  type BoardObject,
  type ObjectKind,
  type Point,
} from "../model";
import { snap } from "./geometry";
import {
  nearestSideFor,
  type BoxOf,
  type IConnectorState,
} from "./connector-geometry";
import { sidePoint } from "./geometry";
import type { ConnectDrop } from "./types";

type IConnectTargetState = IConnectorState & {
  connectDrop: ConnectDrop | null;
};

type IPlanInput = {
  state: IConnectTargetState;
  drop: ConnectDrop;
  choice: "sticker" | "shape" | "clone";
  nextObjectId: () => string;
  nextConnectorId: () => string;
  boxOf: BoxOf;
};

const targetKindFor = (
  choice: IPlanInput["choice"],
  source: BoardObject,
): ObjectKind => {
  if (choice === "sticker") return "sticky";
  if (choice === "shape") return "rect";
  return source.kind;
};

const targetSizeFor = (
  state: IConnectTargetState,
  drop: ConnectDrop,
  choice: IPlanInput["choice"],
  kind: ObjectKind,
) => {
  const raw =
    choice === "clone"
      ? (state.doc.sizes[drop.fromId] ?? DEFAULT_SIZE[kind])
      : DEFAULT_SIZE[kind];
  return { width: snap(raw.width), height: snap(raw.height) };
};

const targetObjectFor = (
  source: BoardObject,
  id: string,
  kind: ObjectKind,
  choice: IPlanInput["choice"],
): BoardObject =>
  choice === "clone"
    ? { ...source, id }
    : { id, kind, text: "", color: colorForKind(kind) };

export const planConnectTarget = ({
  state,
  drop,
  choice,
  nextObjectId,
  nextConnectorId,
  boxOf,
}: IPlanInput) => {
  const source = state.doc.objects[drop.fromId];
  if (!source) return null;
  const kind = targetKindFor(choice, source);
  const size = targetSizeFor(state, drop, choice, kind);
  const id = nextObjectId();
  const target = targetObjectFor(source, id, kind, choice);
  const position = {
    x: snap(drop.x - size.width / 2),
    y: snap(drop.y - size.height / 2),
  };
  const doc: BoardDoc = {
    ...state.doc,
    objects: { ...state.doc.objects, [id]: target },
    sizes: { ...state.doc.sizes, [id]: size },
    order: [...state.doc.order, id],
  };
  const positions: Record<string, Point> = {
    ...state.positions,
    [id]: position,
  };
  const fromBox = boxOf(state, drop.fromId);
  if (!fromBox) return null;
  const anchor = sidePoint(fromBox, drop.fromSide);
  const targetSide =
    nearestSideFor({ ...state, doc, positions }, id, anchor, boxOf) ?? "w";
  const connector = {
    id: nextConnectorId(),
    from: { objectId: drop.fromId, side: drop.fromSide },
    to: { objectId: id, side: targetSide },
    end: "arrow" as const,
  };
  return {
    id,
    doc: { ...doc, connectors: [...doc.connectors, connector] },
    positions,
  };
};
