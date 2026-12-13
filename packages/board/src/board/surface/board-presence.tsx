import * as React from "react";
import type { IBoardCursor } from "../app-types";
import type { IRemoteEdit } from "./use-board-derived";
import type { IBoardSurface } from "./use-board-surface";

type IBoardPresenceProps = { board: IBoardSurface };

const RemoteEdits = ({ edits }: { edits: IRemoteEdit[] }) => (
  <>
    {edits.map(edit => (
      <div
        className="board-remote-edit"
        key={`edit-${edit.id}`}
        style={{
          left: edit.x,
          top: edit.y,
          width: edit.width,
          height: edit.height,
          color: edit.cursor.color ?? "var(--b-accent)",
        }}
      >
        <span
          className="board-remote-edit-name"
          style={{
            background: edit.cursor.color ?? "var(--b-accent)",
          }}
        >
          {edit.cursor.name}
        </span>
      </div>
    ))}
  </>
);

const RemoteCursors = ({ cursors }: { cursors: IBoardCursor[] }) => (
  <>
    {cursors.map(cursor => (
      <div
        className="board-remote-cursor"
        key={cursor.clientId}
        style={{
          left: cursor.x,
          top: cursor.y,
          color: cursor.color ?? "var(--b-accent)",
        }}
      >
        <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true">
          <path
            d="M2 1.5 15.5 11l-6.2 1.3 3.2 5.4-3 1.8-3.2-5.4L2 18Z"
            fill="currentColor"
            stroke="white"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
        <span
          className="board-remote-cursor-name"
          style={{ background: cursor.color ?? "var(--b-accent)" }}
        >
          {cursor.name}
        </span>
      </div>
    ))}
  </>
);

export function BoardPresence({ board }: IBoardPresenceProps) {
  return (
    <>
      <RemoteEdits edits={board.derived.remoteEdits} />
      <RemoteCursors cursors={board.derived.visibleCursors} />
    </>
  );
}
