import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import type {
  IBoardCloud,
  IBoardCursor,
  IBoardPresenceUser,
  IBoardSubscription,
} from "../app-types";

type BoardApi = TypesOf<typeof board>["api"];
type BoardState = StateOf<typeof board, "root">;

type PresenceArgs = {
  api: BoardApi;
  cloud?: IBoardCloud;
  docId?: string;
  chromeHidden: boolean;
  stateRef: React.RefObject<BoardState>;
  editing: string | null;
  cloudReady: React.RefObject<boolean>;
  lastCloudSave: React.RefObject<string>;
  cloudRev: React.RefObject<number>;
};

const isEditing = (state: BoardState) =>
  Boolean(
    state.editing ||
    state.moving ||
    state.settling ||
    state.creating ||
    state.connecting ||
    state.reconnecting ||
    state.lasso ||
    state.pathSnap,
  );

function subscribe(
  {
    api,
    cloud,
    docId,
    stateRef,
    cloudReady,
    lastCloudSave,
    cloudRev,
  }: Pick<
    PresenceArgs,
    | "api"
    | "cloud"
    | "docId"
    | "stateRef"
    | "cloudReady"
    | "lastCloudSave"
    | "cloudRev"
  >,
  setPresence: React.Dispatch<React.SetStateAction<IBoardPresenceUser[]>>,
  setCursors: React.Dispatch<
    React.SetStateAction<Record<string, IBoardCursor>>
  >,
) {
  if (!cloud?.subscribe || !docId) return null;
  return cloud.subscribe(
    docId,
    (snapshot, rev) => {
      if (!cloudReady.current) return;
      const current = stateRef.current;
      const serialized = JSON.stringify({
        doc: current.doc,
        positions: current.positions,
      });
      if (isEditing(current) || serialized !== lastCloudSave.current) return;
      if (typeof rev === "number") cloudRev.current = rev;
      lastCloudSave.current = JSON.stringify(snapshot);
      api.applyRemoteSnapshot(snapshot);
    },
    setPresence,
    cursor =>
      setCursors(previous => ({ ...previous, [cursor.clientId]: cursor })),
  );
}

function useCloudSubscription({
  api,
  cloud,
  docId,
  stateRef,
  cloudReady,
  lastCloudSave,
  cloudRev,
  setPresence,
  setCursors,
}: PresenceArgs & {
  setPresence: React.Dispatch<React.SetStateAction<IBoardPresenceUser[]>>;
  setCursors: React.Dispatch<
    React.SetStateAction<Record<string, IBoardCursor>>
  >;
}) {
  const socketRef = React.useRef<IBoardSubscription | null>(null);
  React.useEffect(() => {
    if (!cloud?.subscribe || !docId) return;
    const subscription = subscribe(
      { api, cloud, docId, stateRef, cloudReady, lastCloudSave, cloudRev },
      setPresence,
      setCursors,
    );
    socketRef.current = subscription ?? null;
    return () => {
      subscription?.close();
      socketRef.current = null;
    };
  }, [
    api,
    cloud,
    docId,
    stateRef,
    cloudReady,
    lastCloudSave,
    cloudRev,
    setPresence,
    setCursors,
  ]);
  return socketRef;
}

function useCursorBroadcast({
  api,
  cloud,
  docId,
  chromeHidden,
  editing,
  socketRef,
}: PresenceArgs & { socketRef: React.RefObject<IBoardSubscription | null> }) {
  const lastPointer = React.useRef<{ x: number; y: number } | null>(null);
  React.useEffect(() => {
    if (!docId || !cloud || chromeHidden) return;
    let lastSent = 0;
    const onMove = (event: PointerEvent) => {
      const now = performance.now();
      if (now - lastSent < 50) return;
      lastSent = now;
      const point = api.viewport.toCanvas(event.clientX, event.clientY);
      lastPointer.current = point;
      socketRef.current?.sendCursor(point.x, point.y, editing);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [api, cloud, docId, chromeHidden, editing, socketRef]);
  React.useEffect(() => {
    const point = lastPointer.current;
    if (point) socketRef.current?.sendCursor(point.x, point.y, editing);
  }, [editing, socketRef]);
}

export function usePresence(args: PresenceArgs) {
  const [presence, setPresence] = React.useState<IBoardPresenceUser[]>([]);
  const [cursors, setCursors] = React.useState<Record<string, IBoardCursor>>(
    {},
  );
  const socketRef = useCloudSubscription({ ...args, setPresence, setCursors });
  useCursorBroadcast({ ...args, socketRef });
  return { presence, cursors };
}
