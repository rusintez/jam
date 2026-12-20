import { DurableObject } from "cloudflare:workers";
import { zBoardEvent, zBoardSnapshot } from "../contracts";
import type { IBoardEvent, IBoardSnapshot } from "../contracts";
import type { Env } from "../env";

type ISnapshotRow = {
  doc_json: string;
  positions_json: string;
  rev: number;
  updated_at: number;
};

type ISocketAttachment = {
  clientId: string;
  userId?: string;
  name: string;
  color?: string;
  picture?: string;
  closed?: boolean;
};

const presenceName = (name: string, userId?: string) =>
  name.trim() || userId?.slice(0, 8) || "Guest";

const presenceColor = (userId?: string) => {
  const palette = [
    "#f97316",
    "#22c55e",
    "#3b82f6",
    "#a855f7",
    "#ec4899",
    "#14b8a6",
  ];
  const key = userId ?? "guest";
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) | 0;
  }
  return palette[Math.abs(hash) % palette.length]!;
};

const decodeSnapshot = (row: ISnapshotRow): IBoardSnapshot => ({
  doc: JSON.parse(row.doc_json) as IBoardSnapshot["doc"],
  positions: JSON.parse(row.positions_json) as IBoardSnapshot["positions"],
});

const parseSocketMessage = (message: string) => {
  try {
    return JSON.parse(message) as {
      t?: string;
      cursor?: { x?: unknown; y?: unknown };
      editing?: unknown;
    };
  } catch {
    return null;
  }
};

const parseEditing = (value: unknown) =>
  typeof value === "string" ? value : null;

const parseCursorFrame = (frame: {
  cursor?: { x?: unknown; y?: unknown };
  editing?: unknown;
}) => {
  const x = frame.cursor?.x;
  const y = frame.cursor?.y;
  if (typeof x !== "number" || typeof y !== "number") return null;
  if (!Number.isFinite(x)) return null;
  if (!Number.isFinite(y)) return null;
  return { cursor: { x, y }, editing: parseEditing(frame.editing) };
};

export class BoardDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS board_snapshots (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          doc_json TEXT NOT NULL,
          positions_json TEXT NOT NULL,
          rev INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/ws") return this.openSocket(request);
    if (url.pathname === "/event") return this.broadcastEvent(request);
    if (url.pathname !== "/snapshot") {
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    if (request.method === "GET") return this.getSnapshot();
    if (request.method === "PUT") return this.putSnapshot(request);
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  private getSnapshot(): Response {
    const row = this.currentRow();
    if (!row) return Response.json({ snapshot: null, rev: 0 }, { status: 404 });
    return Response.json({
      snapshot: decodeSnapshot(row),
      rev: row.rev,
      updatedAt: row.updated_at,
    });
  }

  private currentRow() {
    return this.ctx.storage.sql
      .exec<ISnapshotRow>(
        "SELECT doc_json, positions_json, rev, updated_at FROM board_snapshots WHERE id = 1",
      )
      .toArray()[0];
  }

  private async putSnapshot(request: Request): Promise<Response> {
    if (request.headers.get("x-shell-role") === "viewer") {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsed = zBoardSnapshot.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid board snapshot", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const current = this.currentRow();
    const currentRev = current?.rev ?? 0;
    const ifMatch = request.headers.get("if-match");
    if (ifMatch) {
      const expected = Number(ifMatch.replace(/^"|"$/g, ""));
      if (!Number.isInteger(expected) || expected !== currentRev) {
        return Response.json(
          { error: "Conflict (409)", rev: currentRev },
          { status: 409 },
        );
      }
    }
    const updatedAt = Date.now();
    const rev = currentRev + 1;
    this.ctx.storage.sql.exec(
      `INSERT INTO board_snapshots (id, doc_json, positions_json, rev, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         doc_json = excluded.doc_json,
         positions_json = excluded.positions_json,
         rev = excluded.rev,
         updated_at = excluded.updated_at`,
      JSON.stringify(parsed.data.doc),
      JSON.stringify(parsed.data.positions),
      rev,
      updatedAt,
    );
    this.broadcastFrame({ t: "snapshot", rev, snapshot: parsed.data });
    return Response.json({ rev, updatedAt });
  }

  private openSocket(request: Request): Response {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const userId = request.headers.get("x-shell-user-id") ?? undefined;
    const attachment: ISocketAttachment = {
      clientId: crypto.randomUUID(),
      userId,
      name: presenceName(
        request.headers.get("x-shell-user-name") ?? "",
        userId,
      ),
      color: presenceColor(userId),
      picture: request.headers.get("x-shell-user-picture") ?? undefined,
    };
    server.serializeAttachment(attachment);
    const row = this.currentRow();
    server.send(
      JSON.stringify({
        t: "welcome",
        rev: row?.rev ?? 0,
        snapshot: row ? decodeSnapshot(row) : null,
      }),
    );
    this.broadcastPresence();
    return new Response(null, { status: 101, webSocket: client });
  }

  private broadcastFrame(frame: unknown) {
    const payload = JSON.stringify(frame);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(payload);
      } catch {
        // A closing socket is cleaned up by hibernation.
      }
    }
  }

  private async broadcastEvent(request: Request): Promise<Response> {
    const parsed = zBoardEvent.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return Response.json({ error: "Invalid board event" }, { status: 400 });
    }
    this.broadcastFrame({ t: "event", event: parsed.data } satisfies {
      t: "event";
      event: IBoardEvent;
    });
    return Response.json({ ok: true });
  }

  private presence(excludeClientId?: string) {
    const users: Array<{
      clientId: string;
      userId?: string;
      name: string;
      color?: string;
      picture?: string;
    }> = [];
    for (const socket of this.ctx.getWebSockets()) {
      const attachment =
        socket.deserializeAttachment() as ISocketAttachment | null;
      if (
        !attachment ||
        attachment.closed ||
        attachment.clientId === excludeClientId
      ) {
        continue;
      }
      users.push({
        clientId: attachment.clientId,
        ...(attachment.userId ? { userId: attachment.userId } : {}),
        name: attachment.name,
        ...(attachment.color ? { color: attachment.color } : {}),
        ...(attachment.picture ? { picture: attachment.picture } : {}),
      });
    }
    return users;
  }

  private broadcastPresence() {
    for (const socket of this.ctx.getWebSockets()) {
      const attachment =
        socket.deserializeAttachment() as ISocketAttachment | null;
      if (!attachment || attachment.closed) continue;
      try {
        socket.send(
          JSON.stringify({
            t: "presence",
            users: this.presence(attachment.clientId),
          }),
        );
      } catch {
        // Ignore closing sockets.
      }
    }
  }

  private closeSocket(socket: WebSocket): void {
    const attachment =
      socket.deserializeAttachment() as ISocketAttachment | null;
    if (!attachment || attachment.closed) return;
    socket.serializeAttachment({ ...attachment, closed: true });
    this.broadcastPresence();
  }

  async webSocketClose(socket: WebSocket): Promise<void> {
    this.closeSocket(socket);
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    this.closeSocket(socket);
  }

  private broadcastCursor(
    attachment: ISocketAttachment,
    cursor: { x: number; y: number },
    editing: string | null,
  ) {
    const payload = JSON.stringify({
      t: "cursor",
      clientId: attachment.clientId,
      name: attachment.name,
      color: attachment.color,
      picture: attachment.picture,
      cursor,
      editing,
    });
    for (const socket of this.ctx.getWebSockets()) {
      const peer = socket.deserializeAttachment() as ISocketAttachment | null;
      if (!peer || peer.closed || peer.clientId === attachment.clientId) {
        continue;
      }
      try {
        socket.send(payload);
      } catch {
        // Ignore closing sockets.
      }
    }
  }

  async webSocketMessage(
    socket: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    if (typeof message !== "string") return;
    const frame = parseSocketMessage(message);
    if (!frame) return;
    if (frame.t === "ping") {
      this.pong(socket);
      return;
    }
    if (frame.t !== "presence") return;
    const attachment =
      socket.deserializeAttachment() as ISocketAttachment | null;
    if (!attachment || attachment.closed) return;
    const cursor = parseCursorFrame(frame);
    if (!cursor) return;
    socket.serializeAttachment({ ...attachment });
    this.broadcastCursor(attachment, cursor.cursor, cursor.editing);
  }

  private pong(socket: WebSocket) {
    try {
      socket.send(JSON.stringify({ t: "pong" }));
    } catch {
      // Closing socket.
    }
  }
}
