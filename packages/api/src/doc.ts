import { DurableObject } from "cloudflare:workers";
import { zBoardSnapshot } from "@uikit/protocol";
import type { Env } from "./env";
import { conflictResponse } from "./snapshot-revision";
import {
  decodeSnapshot,
  isPoint,
  parseClientMessage,
  presenceColorFor,
  presenceName,
  presenceUsers,
  type ClientMessage,
  type SocketAttachment,
  type SnapshotRow,
} from "./doc/helpers";

export class DocDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS snapshots (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          doc TEXT NOT NULL,
          positions TEXT NOT NULL,
          rev INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/ws") return this.openSocket(request);
    if (url.pathname !== "/snapshot") {
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    if (request.method === "GET") return this.getSnapshot();
    if (request.method === "PUT") return this.putSnapshot(request);
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  private getSnapshot(): Response {
    const row = this.ctx.storage.sql
      .exec<SnapshotRow>(
        "SELECT doc, positions, rev, updated_at FROM snapshots WHERE id = 1",
      )
      .toArray()[0];
    if (!row) return Response.json({ snapshot: null, rev: 0 }, { status: 404 });
    return Response.json({
      snapshot: decodeSnapshot(row),
      rev: row.rev,
      updatedAt: row.updated_at,
    });
  }

  private async putSnapshot(request: Request): Promise<Response> {
    const parsed = zBoardSnapshot.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid snapshot", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const updatedAt = Date.now();
    const current = this.ctx.storage.sql
      .exec<SnapshotRow>(
        "SELECT doc, positions, rev, updated_at FROM snapshots WHERE id = 1",
      )
      .toArray()[0];
    const conflict = conflictResponse(request, current);
    if (conflict) return conflict;
    const rev = (current?.rev ?? 0) + 1;
    this.ctx.storage.sql.exec(
      `INSERT INTO snapshots (id, doc, positions, rev, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         doc = excluded.doc,
         positions = excluded.positions,
         rev = excluded.rev,
         updated_at = excluded.updated_at`,
      JSON.stringify(parsed.data.doc),
      JSON.stringify(parsed.data.positions),
      rev,
      updatedAt,
    );
    this.broadcast({
      t: "snapshot",
      rev,
      snapshot: parsed.data,
    });
    return Response.json({ rev, updatedAt });
  }

  private openSocket(request: Request): Response {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const userId = request.headers.get("x-uikit-user") ?? "guest";
    const attachment: SocketAttachment = {
      clientId: crypto.randomUUID(),
      userId,
      name: request.headers.get("x-uikit-name")?.trim() || presenceName(userId),
      color: presenceColorFor(userId),
      picture: request.headers.get("x-uikit-picture") || undefined,
      lastSeen: Date.now(),
    };
    server.serializeAttachment(attachment);
    const row = this.ctx.storage.sql
      .exec<SnapshotRow>(
        "SELECT doc, positions, rev, updated_at FROM snapshots WHERE id = 1",
      )
      .toArray()[0];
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

  private presence(excludeUserId?: string) {
    return presenceUsers(this.ctx.getWebSockets(), excludeUserId);
  }

  private broadcastPresence() {
    for (const socket of this.ctx.getWebSockets()) {
      const attachment =
        socket.deserializeAttachment() as SocketAttachment | null;
      if (!attachment || attachment.closed) continue;
      try {
        socket.send(
          JSON.stringify({
            t: "presence",
            users: this.presence(attachment.userId),
          }),
        );
      } catch {
        // The socket is closing; the next presence update will omit it.
      }
    }
  }

  private closeSocket(socket: WebSocket): void {
    const attachment =
      socket.deserializeAttachment() as SocketAttachment | null;
    if (!attachment) return;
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
    attachment: SocketAttachment,
    cursor: { x: number; y: number },
    editing: string | null,
  ) {
    const payload = JSON.stringify({
      t: "cursor",
      clientId: attachment.clientId,
      name: attachment.name,
      color: attachment.color,
      cursor,
      editing,
    });
    for (const socket of this.ctx.getWebSockets()) {
      const peer = socket.deserializeAttachment() as SocketAttachment | null;
      if (!peer || peer.closed || peer.clientId === attachment.clientId) {
        continue;
      }
      try {
        socket.send(payload);
      } catch {
        // Ignore a socket that is closing.
      }
    }
  }

  private broadcast(message: {
    t: "snapshot";
    rev: number;
    snapshot: { doc: unknown; positions: unknown };
  }) {
    const payload = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(payload);
      } catch {
        // A socket raced with shutdown; hibernation cleans it up.
      }
    }
  }

  private handleCursorMessage(socket: WebSocket, parsed: ClientMessage) {
    if (parsed.t !== "presence" || !isPoint(parsed.cursor)) return;
    const attachment =
      socket.deserializeAttachment() as SocketAttachment | null;
    if (!attachment || attachment.closed) return;
    const editing =
      parsed.editing === null || typeof parsed.editing === "string"
        ? parsed.editing
        : null;
    socket.serializeAttachment({ ...attachment, lastSeen: Date.now() });
    this.broadcastCursor(attachment, parsed.cursor, editing);
  }

  async webSocketMessage(
    socket: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    const parsed = parseClientMessage(message);
    if (!parsed) return;
    if (parsed.t === "ping") {
      const attachment =
        socket.deserializeAttachment() as SocketAttachment | null;
      if (attachment) {
        socket.serializeAttachment({ ...attachment, lastSeen: Date.now() });
      }
      socket.send(JSON.stringify({ t: "pong" }));
      this.broadcastPresence();
      return;
    }
    this.handleCursorMessage(socket, parsed);
  }
}
