import { DurableObject } from "cloudflare:workers";
import type { IWorkspaceEvent } from "../contracts";
import type { Env } from "../env";

export class WorkspaceDO extends DurableObject<Env> {
  private broadcast(event: IWorkspaceEvent) {
    const message = JSON.stringify(event);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(message);
      } catch {
        // Disconnected sockets are cleaned up by the runtime.
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const upgrade = request.headers.get("upgrade");
    if (upgrade?.toLowerCase() === "websocket") {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    if (request.method === "POST" && url.pathname.endsWith("/broadcast")) {
      const event = (await request.json()) as IWorkspaceEvent;
      this.broadcast(event);
      return Response.json({ ok: true });
    }
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    if (typeof message !== "string") return;
    if (message === "ping") socket.send("pong");
  }
}
