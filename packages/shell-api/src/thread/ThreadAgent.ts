import { DurableObject } from "cloudflare:workers";
import { createRegistry, Harness } from "@earendil-works/pi-durable";
import { Lifecycle } from "agents/lifecycle";
import { PiHarness } from "agents/harness/pi";
import { webSearchTool } from "agents/websearch/pi";
import { webFetchTool } from "agents/webfetch/pi";
import { createShellWebSearchSource } from "../web/search";
import type {
  IThreadEvent,
  IThreadMessage,
  IThreadSnapshot,
  IWorkspaceEvent,
} from "../contracts";
import {
  getResourceLinks,
  getThreadById,
  getThreadSummary,
  updateThreadSummary,
} from "../db/threads";
import { messageText, summaryLine, type IThreadRow } from "../db/rows";
import type { Env } from "../env";
import { cosSystemPrompt, createCosToolRegistrations } from "../mcp/cos";
import type { IMcpActor } from "../mcp/service/core";
import { notifyWorkspace } from "../workspace/notify";
import { createDeepSeekModels } from "./models";
import { MAX_TURNS_PER_RUN } from "./limits";
import { runPiTurn } from "./pi-turn";
import {
  createSandboxToolRegistrations,
  sandboxSystemPrompt,
} from "../sandboxes/tools";
import { seedDraft } from "./seed";
import {
  appendMessage,
  findMessageByMutation,
  hasMeta,
  initThreadStore,
  lastEventSeq,
  listEvents,
  listMessages,
  listRuns,
  setMeta,
} from "./store";

type ISendBody = {
  clientMutationId: string;
  parts: IThreadMessage["parts"];
};

const internalUser = (request: Request) => ({
  id: request.headers.get("x-shell-user-id") ?? "u-unknown",
  name: request.headers.get("x-shell-user-name") ?? "Teammate",
  picture: request.headers.get("x-shell-user-picture") || null,
});

export class ThreadAgent extends DurableObject<Env> {
  private readonly models = createDeepSeekModels(this.env.DEEPSEEK_API_KEY);
  private readonly registry = createRegistry();
  private threadId = this.ctx.id.name?.replace(/^thread:/, "") ?? "";
  private toolsInstalled = false;

  readonly harness = new PiHarness({
    agentName: "ShellThread",
    harness: async ({ storage, context, onWake }) => {
      await this.installTools();
      return Harness.open(
        storage,
        {
          models: this.models,
          registry: this.registry,
          onWake,
          settings: {
            retry: { enabled: true, maxRetries: 2, baseDelayMs: 800 },
            progress: { persistWithinMs: 120 },
          },
        },
        context,
      );
    },
    defaults: {
      model: {
        provider: "deepseek",
        id:
          this.env.DEEPSEEK_MODEL === "deepseek-v4-pro"
            ? "deepseek-v4-pro"
            : "deepseek-flash",
      },
      thinkingLevel: "low",
      maxTurns: MAX_TURNS_PER_RUN,
    },
  });

  private readonly lifecycle = Lifecycle.install(this).use(this.harness);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    initThreadStore(ctx.storage.sql);
  }

  private async installTools() {
    if (this.toolsInstalled) return;
    this.toolsInstalled = true;
    this.registry.install({
      name: "shell-sandbox",
      sections: [
        { key: "preamble", render: () => sandboxSystemPrompt(), tag: false },
      ],
      tools: [
        ...createSandboxToolRegistrations(this.env, this.threadId),
        webSearchTool({
          source: createShellWebSearchSource(this.env.AI),
          limit: 5,
          timeoutMs: 25_000,
        }),
        webFetchTool({ binding: this.env.AI }),
      ],
    });
    await this.installCosTools();
  }

  private async installCosTools() {
    const thread = await getThreadById(this.env.DB, this.threadId);
    if (!thread || thread.kind !== "cos") return;
    const principal = await this.env.DB.prepare(
      `SELECT u.id, u.email, u.name, u.picture
       FROM threads t
       JOIN workspaces w ON w.id = t.workspace_id
       JOIN accounts a ON a.id = w.account_id
       JOIN users u ON u.id = a.principal_user_id
       WHERE t.id = ?`,
    )
      .bind(this.threadId)
      .first<IMcpActor>();
    if (!principal) return;
    this.registry.install({
      name: "shell-cos",
      sections: [
        {
          key: "workspace",
          render: () => cosSystemPrompt(thread.workspace_id),
          tag: false,
        },
      ],
      tools: createCosToolRegistrations(
        this.env,
        principal,
        thread.workspace_id,
      ),
    });
  }

  private get sql() {
    return this.ctx.storage.sql;
  }

  private broadcast(event: IThreadEvent) {
    const message = JSON.stringify(event);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(message);
      } catch {
        // Disconnected sockets are cleaned up by the runtime.
      }
    }
  }

  private canSeed(thread: IThreadRow) {
    return (
      thread.last_message_at !== null &&
      Boolean(thread.last_summary) &&
      listMessages(this.sql).length === 0
    );
  }

  private seedFromThread(thread: IThreadRow) {
    if (!this.canSeed(thread)) return;
    appendMessage(this.sql, seedDraft(thread, Boolean(thread.read_only)));
  }

  private async ensureSeeded(thread: IThreadRow) {
    if (hasMeta(this.sql, "seeded")) return;
    this.seedFromThread(thread);
    setMeta(this.sql, "seeded", "1");
  }

  private async snapshot(threadId: string, request: Request) {
    const thread = await getThreadById(this.env.DB, threadId);
    if (!thread)
      return Response.json({ error: "Thread not found" }, { status: 404 });
    await this.ensureSeeded(thread);
    const summary = await getThreadSummary(this.env.DB, threadId);
    if (!summary)
      return Response.json({ error: "Thread not found" }, { status: 404 });
    const user = internalUser(request);
    const snapshot: IThreadSnapshot = {
      thread: summary,
      seq: lastEventSeq(this.sql),
      messages: listMessages(this.sql),
      runs: listRuns(this.sql),
      resourceLinks: await getResourceLinks(this.env.DB, threadId),
      presence: [
        {
          userId: user.id,
          name: user.name,
          picture: user.picture,
          color: "#18181b",
        },
      ],
    };
    return Response.json(snapshot);
  }

  private async notifySummary(thread: IThreadRow, message: IThreadMessage) {
    const summary = await updateThreadSummary(this.env.DB, thread.id, {
      lastMessageAt: message.createdAt,
      lastSummary: summaryLine(messageText(message.parts) || "New activity"),
      lastAuthorName: message.authorName,
    });
    if (!summary) return;
    const events: IWorkspaceEvent[] = [
      { type: "thread.updated", thread: summary },
      {
        type: "inbox.updated",
        row: {
          threadId: summary.id,
          workspaceId: summary.workspaceId,
          threadTitle: summary.title,
          readOnly: summary.readOnly,
          lastMessageAt: summary.lastMessageAt ?? summary.createdAt,
          lastSummary: summary.lastSummary ?? "",
          lastAuthorName: summary.lastAuthorName ?? "Unknown",
        },
      },
    ];
    for (const event of events) {
      await notifyWorkspace(this.env, summary.workspaceId, event);
    }
  }

  private startRun(
    thread: IThreadRow,
    requestId: string,
    message: IThreadMessage,
    userText: string,
  ) {
    const runId = crypto.randomUUID();
    const task = runPiTurn({
      env: this.env,
      sql: this.sql,
      harness: () => this.harness,
      thread,
      runId,
      requestId,
      userMessageId: message.id,
      userText,
      broadcast: event => this.broadcast(event),
      commitSummary: msg => this.notifySummary(thread, msg),
    }).catch(error => {
      console.error(error instanceof Error ? error.stack : error);
    });
    this.ctx.waitUntil(task);
    return runId;
  }

  private async postMessage(threadId: string, request: Request) {
    const thread = await getThreadById(this.env.DB, threadId);
    if (!thread)
      return Response.json({ error: "Thread not found" }, { status: 404 });
    if (thread.read_only)
      return Response.json({ error: "Thread is read-only" }, { status: 403 });
    const isPrincipal = request.headers.get("x-shell-principal") === "true";
    if (thread.kind === "cos" && !isPrincipal) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = (await request.json()) as ISendBody;
    const existing = findMessageByMutation(this.sql, body.clientMutationId);
    if (existing) {
      return Response.json({
        clientMutationId: body.clientMutationId,
        messageId: existing.id,
        seq: existing.seq,
      });
    }
    await this.ensureSeeded(thread);
    const user = internalUser(request);
    const message: Omit<IThreadMessage, "seq"> = {
      id: `m-${crypto.randomUUID()}`,
      threadId,
      authorKind: "user",
      authorId: user.id,
      authorName: user.name,
      authorPicture: user.picture,
      parts: body.parts,
      runId: null,
      clientMutationId: body.clientMutationId,
      createdAt: Date.now(),
    };
    const created = appendMessage(this.sql, message);
    this.broadcast(created.event);
    await this.notifySummary(thread, created.message);
    const userText = messageText(created.message.parts);
    this.startRun(thread, body.clientMutationId, created.message, userText);
    return Response.json({
      clientMutationId: body.clientMutationId,
      messageId: created.message.id,
      seq: created.message.seq,
    });
  }

  private async cancelRun(runId: string) {
    const ok = await this.harness
      .session()
      .abort(runId)
      .catch(() => false);
    return Response.json({ ok });
  }

  private handleWebSocket(request: Request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const after = Number(new URL(request.url).searchParams.get("after") ?? 0);
    for (const event of listEvents(
      this.sql,
      Number.isFinite(after) ? after : 0,
    )) {
      server.send(JSON.stringify(event));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  private handlePost(threadId: string, request: Request, pathname: string) {
    if (pathname.endsWith("/messages"))
      return this.postMessage(threadId, request);
    if (pathname.endsWith("/cancel")) return this.cancelRoute(request);
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  private async cancelRoute(request: Request) {
    const body = (await request.json()) as { runId?: string };
    return body.runId
      ? await this.cancelRun(body.runId)
      : Response.json({ error: "Missing runId" }, { status: 400 });
  }

  async fetch(request: Request): Promise<Response> {
    const threadId = request.headers.get("x-shell-thread-id");
    if (!threadId)
      return Response.json({ error: "Missing thread" }, { status: 400 });
    this.threadId = threadId;
    const upgrade = request.headers.get("upgrade");
    if (upgrade?.toLowerCase() === "websocket")
      return this.handleWebSocket(request);
    const url = new URL(request.url);
    if (url.pathname.endsWith("/snapshot"))
      return this.snapshot(threadId, request);
    if (request.method === "POST")
      return this.handlePost(threadId, request, url.pathname);
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  private replay(socket: WebSocket, after: number) {
    for (const event of listEvents(this.sql, after)) {
      socket.send(JSON.stringify(event));
    }
  }

  private handleFrame(socket: WebSocket, message: string) {
    let frame: { type?: string; after?: number; runId?: string };
    try {
      frame = JSON.parse(message);
    } catch {
      return;
    }
    if (frame.type === "subscribe") {
      this.replay(socket, typeof frame.after === "number" ? frame.after : 0);
    }
    if (frame.type === "cancel_run" && frame.runId) {
      void this.harness.session().abort(frame.runId);
    }
  }

  webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    if (typeof message === "string") this.handleFrame(socket, message);
  }

  webSocketClose(socket: WebSocket) {
    try {
      socket.close();
    } catch {
      // Already closed.
    }
  }
}
