/* oxlint-disable complexity, max-lines-per-function */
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

export function usePresence({
  api,
  cloud,
  docId,
  chromeHidden,
  stateRef,
  editing,
  cloudReady,
  lastCloudSave,
  cloudRev,
}: PresenceArgs) {
  const [presence, setPresence] = React.useState<IBoardPresenceUser[]>([]);
  const [cursors, setCursors] = React.useState<Record<string, IBoardCursor>>(
    {},
  );
  const socketRef = React.useRef<IBoardSubscription | null>(null);
  const lastPointer = React.useRef<{ x: number; y: number } | null>(null);

  React.useEffect(() => {
    if (!cloud?.subscribe || !docId) return;
    const subscription = cloud.subscribe(
      docId,
      (snapshot, rev) => {
        if (!cloudReady.current) return;
        const current = stateRef.current;
        const active = Boolean(
          current.editing ||
          current.moving ||
          current.settling ||
          current.creating ||
          current.connecting ||
          current.reconnecting ||
          current.lasso ||
          current.pathSnap,
        );
        const serialized = JSON.stringify({
          doc: current.doc,
          positions: current.positions,
        });
        if (active || serialized !== lastCloudSave.current) return;
        if (typeof rev === "number") cloudRev.current = rev;
        lastCloudSave.current = JSON.stringify(snapshot);
        api.applyRemoteSnapshot(snapshot);
      },
      setPresence,
      cursor =>
        setCursors(previous => ({
          ...previous,
          [cursor.clientId]: cursor,
        })),
    );
    socketRef.current = subscription;
    return () => {
      subscription.close();
      socketRef.current = null;
    };
    // Refs and the API instance are stable for the subscription lifetime.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, [api, cloud, docId]);

  React.useEffect(() => {
    if (!docId || !cloud || chromeHidden) return;
    let lastSent = 0;
    const onMove = (event: PointerEvent) => {
      const now = performance.now();
      // Cap pointer traffic at 20 Hz; receivers ease between samples in CSS.
      if (now - lastSent < 50) return;
      lastSent = now;
      const point = api.viewport.toCanvas(event.clientX, event.clientY);
      lastPointer.current = point;
      socketRef.current?.sendCursor(point.x, point.y, editing);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
    // Pointer listeners are rebound only when visibility or the board changes.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, [api, cloud, docId, chromeHidden]);

  React.useEffect(() => {
    const point = lastPointer.current;
    if (!point) return;
    socketRef.current?.sendCursor(point.x, point.y, editing);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, [editing]);

  return { presence, cursors };
}
