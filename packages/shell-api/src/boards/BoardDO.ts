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

type IVersionRow = {
  id: string;
  snapshot_json: string;
  label: string | null;
  created_by_name: string | null;
  created_by_email: string | null;
  created_at: number;
  size: number;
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

const parseVersionSnapshot = (json: string): IBoardSnapshot | null => {
  try {
    const parsed = zBoardSnapshot.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

const versionIdFromPath = (pathname: string) => {
  if (!pathname.endsWith("/restore")) return null;
  return decodeURIComponent(
    pathname.slice("/versions/".length, -"/restore".length),
  );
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
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS board_versions (
          id TEXT PRIMARY KEY,
          snapshot_json TEXT NOT NULL,
          label TEXT,
          created_by_id TEXT,
          created_by_name TEXT,
          created_by_email TEXT,
          created_at INTEGER NOT NULL
        );
      `);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/ws") return this.openSocket(request);
    if (url.pathname === "/event") return this.broadcastEvent(request);
    if (url.pathname === "/versions") return this.versionsRoute(request);
    if (url.pathname.startsWith("/versions/")) {
      return this.versionRestoreRoute(url.pathname, request);
    }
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
    this.storeVersion(parsed.data, null, request);
    this.broadcastFrame({ t: "snapshot", rev, snapshot: parsed.data });
    return Response.json({ rev, updatedAt });
  }

  private versionAuthor(request: Request) {
    return {
      id: request.headers.get("x-shell-user-id") ?? null,
      name: request.headers.get("x-shell-user-name") ?? null,
      email: request.headers.get("x-shell-user-email") ?? null,
    };
  }

  private storeVersion(
    snapshot: IBoardSnapshot,
    label: string | null,
    request: Request,
  ) {
    const author = this.versionAuthor(request);
    const id = `ver-${crypto.randomUUID()}`;
    this.ctx.storage.sql.exec(
      `INSERT INTO board_versions
        (id, snapshot_json, label, created_by_id, created_by_name,
         created_by_email, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      JSON.stringify(snapshot),
      label,
      author.id,
      author.name,
      author.email,
      Date.now(),
    );
    this.ctx.storage.sql.exec(
      `DELETE FROM board_versions WHERE id NOT IN (
         SELECT id FROM board_versions ORDER BY created_at DESC, id DESC LIMIT 50
       )`,
    );
    return id;
  }

  private listVersions() {
    const rows = this.ctx.storage.sql
      .exec<IVersionRow>(
        `SELECT id, label, created_by_name, created_by_email, created_at,
                LENGTH(snapshot_json) AS size
        FROM board_versions ORDER BY created_at DESC, rowid DESC`,
      )
      .toArray();
    return Response.json({
      versions: rows.map(row => ({
        id: row.id,
        createdAt: row.created_at,
        label: row.label,
        size: Number(row.size ?? 0),
        author: row.created_by_email
          ? { name: row.created_by_name, email: row.created_by_email }
          : null,
      })),
    });
  }

  private versionsRoute(request: Request): Response {
    if (request.method === "GET") return this.listVersions();
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    const current = this.currentRow();
    if (!current) {
      return Response.json({ error: "Snapshot unavailable" }, { status: 404 });
    }
    this.storeVersion(decodeSnapshot(current), "Manual snapshot", request);
    return Response.json({ ok: true }, { status: 201 });
  }

  private versionRow(versionId: string) {
    return this.ctx.storage.sql
      .exec<{ snapshot_json: string }>(
        "SELECT snapshot_json FROM board_versions WHERE id = ?",
        versionId,
      )
      .toArray()[0];
  }

  private writeSnapshot(snapshot: IBoardSnapshot, rev: number) {
    const updatedAt = Date.now();
    this.ctx.storage.sql.exec(
      `INSERT INTO board_snapshots (id, doc_json, positions_json, rev, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         doc_json = excluded.doc_json,
         positions_json = excluded.positions_json,
         rev = excluded.rev,
         updated_at = excluded.updated_at`,
      JSON.stringify(snapshot.doc),
      JSON.stringify(snapshot.positions),
      rev,
      updatedAt,
    );
    return updatedAt;
  }

  private async versionRestoreRoute(
    pathname: string,
    request: Request,
  ): Promise<Response> {
    if (request.method !== "POST") {
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    const versionId = versionIdFromPath(pathname);
    if (!versionId) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    const version = this.versionRow(versionId);
    if (!version) {
      return Response.json({ error: "Version not found" }, { status: 404 });
    }
    const snapshot = parseVersionSnapshot(version.snapshot_json);
    if (!snapshot) {
      return Response.json({ error: "Invalid version" }, { status: 400 });
    }
    const current = this.currentRow();
    if (current) {
      this.storeVersion(decodeSnapshot(current), "Before restore", request);
    }
    const rev = (current?.rev ?? 0) + 1;
    const updatedAt = this.writeSnapshot(snapshot, rev);
    this.broadcastFrame({ t: "snapshot", rev, snapshot });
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
