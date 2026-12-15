import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { connectorStyle, type Point } from "../model";
import { registerTouchTap } from "../engine/double-tap";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

export function PathEndpoints({
  id,
  route,
  api,
}: {
  id: string;
  route: { x: number; y: number }[];
  api: BoardApi;
}) {
  const start = route[0]!;
  const end = route[route.length - 1]!;
  return (
    <>
      {[
        { point: start, side: "from" as const, label: "start" },
        { point: end, side: "to" as const, label: "end" },
      ].map(({ point, side, label }) => (
        <button
          key={side}
          type="button"
          className={`board-path-endpoint${side === "to" ? " board-path-endpoint--end" : ""}`}
          style={{ left: point.x, top: point.y }}
          aria-label={`Move ${label} endpoint`}
          title={`Drag to reattach the ${label}`}
          tabIndex={-1}
          onPointerDown={event => {
            event.preventDefault();
            event.stopPropagation();
            api.startReconnect(id, side, event.nativeEvent);
          }}
        />
      ))}
    </>
  );
}

const segmentPointerDown = (
  api: BoardApi,
  id: string,
  index: number,
  event: React.PointerEvent<HTMLButtonElement>,
) => {
  event.preventDefault();
  event.stopPropagation();
  if (
    registerTouchTap(api.touch, `segment:${id}:${index}`, event.pointerType)
  ) {
    api.removePathSegment(id, index);
    return;
  }
  api.startPathSegment(id, index, event.nativeEvent);
};

function PathSegmentButton({
  id,
  api,
  index,
  point,
  next,
}: {
  id: string;
  api: BoardApi;
  index: number;
  point: Point;
  next: Point;
}) {
  const length = Math.hypot(next.x - point.x, next.y - point.y);
  if (length < 18) return null;
  const horizontal = point.y === next.y;
  return (
    <button
      type="button"
      className={`board-path-segment board-path-segment--${horizontal ? "h" : "v"}`}
      style={{ left: (point.x + next.x) / 2, top: (point.y + next.y) / 2 }}
      aria-label={`Move ${horizontal ? "horizontal" : "vertical"} segment`}
      title="Drag to move · double-click to merge away"
      tabIndex={-1}
      onPointerDown={event => segmentPointerDown(api, id, index, event)}
      onDoubleClick={event => {
        event.preventDefault();
        event.stopPropagation();
        api.removePathSegment(id, index);
      }}
    >
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="M6 1.5v9M3.5 4 6 1.5 8.5 4M3.5 8 6 10.5 8.5 8" />
      </svg>
    </button>
  );
}

export function PathSegments({
  id,
  route,
  api,
}: {
  id: string;
  route: Point[];
  api: BoardApi;
}) {
  return (
    <>
      {route.slice(0, -1).map((point, index) => (
        <PathSegmentButton
          key={`segment-${index}`}
          id={id}
          api={api}
          index={index}
          point={point}
          next={route[index + 1]!}
        />
      ))}
    </>
  );
}
export function PathJoints({
  id,
  route,
  api,
}: {
  id: string;
  route: { x: number; y: number }[];
  api: BoardApi;
}) {
  return (
    <>
      {route.slice(1, -1).map((point, index) => (
        <button
          key={`joint-${index}`}
          type="button"
          className="board-path-joint"
          style={{ left: point.x, top: point.y }}
          aria-label={`Joint ${index + 1}`}
          title="Drag joint · double-click to remove"
          tabIndex={-1}
          onPointerDown={event => {
            event.preventDefault();
            event.stopPropagation();
            if (
              registerTouchTap(
                api.touch,
                `joint:${id}:${index}`,
                event.pointerType,
              )
            ) {
              api.removePathJoint(id, index + 1);
              return;
            }
            api.startPathJoint(id, index + 1, event.nativeEvent);
          }}
          onDoubleClick={event => {
            event.preventDefault();
            event.stopPropagation();
            api.removePathJoint(id, index + 1);
          }}
        />
      ))}
    </>
  );
}

export function ConnectorPathEditor({
  state,
  api,
}: {
  state: BoardState;
  api: BoardApi;
}) {
  const id = state.selectedConnector;
  const connector = id
    ? state.doc.connectors.find(item => item.id === id)
    : null;
  if (!id || !connector) return null;
  const style = connectorStyle(connector);
  const route = api.connectorRoute(state, id);
  if (route.length < 2) return null;
  return (
    <div className="board-path-editor">
      <PathEndpoints id={id} route={route} api={api} />
      {style.join === "elbow" ? (
        <PathSegments id={id} route={route} api={api} />
      ) : null}
      {style.join === "elbow" ? (
        <PathJoints id={id} route={route} api={api} />
      ) : null}
    </div>
  );
}

export function PathSnapGuide({
  state,
  api,
}: {
  state: BoardState;
  api: BoardApi;
}) {
  const snap = state.pathSnap;
  const id = state.selectedConnector;
  if (!snap || !id) return null;
  const route = api.connectorRoute(state, id);
  if (route.length < 2) return null;
  const xs = route.map(point => point.x);
  const ys = route.map(point => point.y);
  const pad = 80;
  const minX = Math.min(...xs) - pad;
  const maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad;
  const maxY = Math.max(...ys) + pad;
  return (
    <div
      className={`board-path-snap-guide board-path-snap-guide--${snap.axis}`}
      style={
        snap.axis === "x"
          ? { left: snap.value, top: minY, height: maxY - minY }
          : { top: snap.value, left: minX, width: maxX - minX }
      }
    />
  );
}
