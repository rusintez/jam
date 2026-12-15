import { BOARD_SKILLS } from "./agent/prompts";
import { DurableObject } from "cloudflare:workers";
import { createModels } from "@earendil-works/pi-ai/models";
import { deepseekProvider } from "@earendil-works/pi-ai/providers/deepseek";
import {
  createRegistry,
  Harness,
  type ToolRegistration,
} from "@earendil-works/pi-durable";
import { PiHarness, skills as piSkills } from "agents/harness/pi";
import type { Context } from "@earendil-works/chord/context";
import * as agentSkills from "agents/skills";
import { Lifecycle } from "agents/lifecycle";
import { WebSockets } from "agents/websockets";
import {
  zAgentActions,
  zBoardSnapshot,
  type IAgentAction,
  type IBoardSnapshot,
} from "@uikit/protocol";
import { eventPayload } from "./events";
import type { IAgentAttachment } from "./attachments";
import { parseAgentBoardContext } from "./board-sense";
import type { Env } from "./env";
import type { FinalAgentRunStatus } from "./agent-run-state";
import { initAgentTables } from "./agent/storage";
import {
  buildBoardWire,
  saveBoardState,
  storedBoardState,
} from "./agent/board";
import { fallbackText, requestText } from "./agent/context";

import { type AgentMessage } from "./agent/messages";
import {
  activity,
  historyPage,
  latestAssistantAfter,
  markApplied,
  saveMessage,
  saveTimeoutReply,
} from "./agent/store";
import { readEvents, readRecentEvents } from "./agent/event-store";
import {
  markSubagentsDelivered,
  pendingSubagentResults,
} from "./agent/subagents";
import {
  finishRunRecord,
  hasRunningRunRows,
  hasRunningSubagentRows,
  startRunRecord,
} from "./agent/runs";
import { credentialStore } from "./agent/credentials";
import { COMPACTION_SETTINGS } from "./agent/compaction";
import { createAgentTools } from "./agent/tool-factories";
import { delegateAgent, spawnAgent } from "./agent/subagent-tools";
import { handleAgentRequest } from "./agent/routes";
import { recoverRunningRuns, syncRunningSubagents } from "./agent/recovery";
import { publishAssistant as publishAssistantFor } from "./agent/suggestions-runtime";
import { createAgentWebSockets, installBoardTooling } from "./agent/setup";
import {
  createRecoveryHost,
  createSubagentHost,
  createSuggestionHost,
} from "./agent/host-adapters";
import {
  agentCompactContext,
  agentConfigureRoot,
  agentMaybeCompactAfterRun,
  agentPromptInput,
  agentRunPrompt,
  agentTimeoutRuns,
} from "./agent/turn-runtime";

type AgentAttachment = IAgentAttachment;

export class BoardAgent extends DurableObject<Env> {
  private readonly models = createModels({
    credentials: credentialStore(this.env.DEEPSEEK_API_KEY),
  });
  private readonly registry = createRegistry();
  private readonly webSockets: WebSockets;
  private readonly harness: PiHarness;
  private readonly lifecycle: ReturnType<typeof Lifecycle.install>;
  private pendingActions: IAgentAction[] = [];
  private imageActions: IAgentAction[] = [];
  private skillsLoaded = false;
  private docId: string | null = null;
  private agentRole: string | null = null;
  private agentContext: Context | null = null;
  private boardSnapshot: IBoardSnapshot | null = null;
  private boardRev = 0;
  private boardWire = "";
  private boardSelected: string[] = [];
  private boardViewport: [number, number, number] = [0, 0, 1];

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.models.setProvider(deepseekProvider());
    const model =
      this.models.getModel("deepseek", "deepseek-flash") ??
      this.models.getModel("deepseek", "deepseek-v4-pro");
    if (!model) throw new Error("DeepSeek model unavailable");
    installBoardTooling({
      registry: this.registry,
      env: this.env,
      captureBoardBoundary: reason => this.captureBoardBoundary(reason),
      agentTools: () => this.agentTools(),
      addEvent: (kind, data) => this.addEvent(kind, data),
    });
    this.webSockets = createAgentWebSockets({
      events: after => this.events(after),
    });
    this.harness = new PiHarness({
      harness: async ({ storage, context, instrument }) => {
        this.agentContext = context;
        if (!this.skillsLoaded) {
          this.skillsLoaded = true;
          this.registry.install(
            await piSkills([
              agentSkills.manifest({
                id: "board-skills",
                skills: BOARD_SKILLS,
              }),
            ]),
          );
        }
        return Harness.open(
          storage,
          instrument({
            models: this.models,
            registry: this.registry,
            settings: {
              compaction: COMPACTION_SETTINGS,
            },
          }),
          context,
        );
      },
      defaults: { model, thinkingLevel: "low", maxTurns: 200 },
    });
    this.lifecycle = Lifecycle.install(this)
      .use(this.webSockets)
      .use(this.harness);
    initAgentTables(this.ctx.storage.sql);
  }

  private agentTools() {
    return createAgentTools({
      env: this.env,
      docId: () => this.docId,
      sql: () => this.ctx.storage.sql,
      currentBoard: () => this.currentBoard(),
      boardRev: () => this.boardRev,
      pendingActions: () => this.pendingActions,
      sense: () => ({
        selected: this.boardSelected,
        viewport: this.boardViewport,
      }),
      canEdit: () => this.canEdit(),
      onImageAction: action => {
        this.imageActions.push(action);
      },
      propose: args => this.propose(args),
      spawn: (args, api, context) => this.spawn(args, api, context),
      delegate: (args, api, context) => this.delegate(args, api, context),
    });
  }

  private propose(args: unknown) {
    const parsed = zAgentActions.safeParse(
      (args as { actions?: unknown }).actions,
    );
    if (!parsed.success) {
      return {
        output: [
          {
            type: "text" as const,
            text: "Invalid action proposal. Use only the documented action fields.",
          },
        ],
      };
    }
    this.pendingActions.push(...parsed.data);
    const total = this.pendingActions.length;
    return {
      output: [
        {
          type: "text" as const,
          text: `Queued ${parsed.data.length} board edit${parsed.data.length === 1 ? "" : "s"}; ${total} total queued this turn. Actions apply after the turn ends, so board reads will not show them yet. Continue with the next batch and do not retry queued edits.`,
        },
      ],
    };
  }

  private addActivity(
    id: string,
    kind: string,
    label: string,
    status = "running",
  ) {
    this.ctx.storage.sql.exec(
      "INSERT OR IGNORE INTO agent_activity (id, kind, label, status, created_at) VALUES (?, ?, ?, ?, ?)",
      id,
      kind,
      label.slice(0, 300),
      status,
      Date.now(),
    );
  }

  private finishActivity(id: string, status: string, note?: string) {
    if (note) {
      this.ctx.storage.sql.exec(
        "UPDATE agent_activity SET status = ?, label = label || ' · ' || ? WHERE id = ?",
        status,
        note.slice(0, 160),
        id,
      );
      return;
    }
    this.ctx.storage.sql.exec(
      "UPDATE agent_activity SET status = ? WHERE id = ?",
      status,
      id,
    );
  }

  private activity() {
    return activity(this.ctx.storage.sql);
  }

  private async loadDocBoard() {
    if (!this.docId) return;
    try {
      const stub = this.env.DOCS.get(this.env.DOCS.idFromName(this.docId));
      const response = await stub.fetch("https://doc.internal/snapshot");
      if (!response.ok) {
        this.boardSnapshot = null;
        this.boardRev = 0;
        return;
      }
      const data = (await response.json()) as {
        snapshot?: IBoardSnapshot | null;
        rev?: number;
      };
      const parsed = zBoardSnapshot.safeParse(data.snapshot);
      this.boardSnapshot = parsed.success ? parsed.data : null;
      this.boardRev = Math.max(0, Number(data.rev) || 0);
    } catch {
      this.boardSnapshot = null;
      this.boardRev = 0;
    }
  }

  private async prepareBoardWire(context: string) {
    const parsed = parseAgentBoardContext(context);
    this.boardSelected = parsed.selected;
    this.boardViewport = parsed.viewport;
    await this.loadDocBoard();
    const stored = storedBoardState(this.ctx.storage.sql);
    this.boardWire = buildBoardWire(
      this.boardSnapshot,
      this.boardRev,
      stored,
      parsed,
    );
    return this.boardWire;
  }

  private async currentBoard() {
    if (!this.boardSnapshot) await this.loadDocBoard();
    return this.boardSnapshot;
  }

  private captureBoardBoundary(reason: string) {
    if (!this.boardSnapshot) return;
    const title = this.boardSnapshot.doc.title || "untitled board";
    const ids = this.boardSnapshot.doc.order.slice(0, 40).join(", ");
    const text = `Compaction boundary (${reason}): ${title}. Object IDs: ${ids}`;
    this.ctx.storage.sql.exec(
      "INSERT INTO agent_memory (id, text, tags, created_at) VALUES (?, ?, ?, ?)",
      crypto.randomUUID(),
      text.slice(0, 2_000),
      "compaction",
      Date.now(),
    );
  }

  private addEvent(kind: string, data: unknown) {
    const created = Date.now();
    const payload = eventPayload(kind, data);
    const row = this.ctx.storage.sql
      .exec<{ seq: number }>(
        "INSERT INTO agent_events (kind, data, created_at) VALUES (?, ?, ?) RETURNING seq",
        kind,
        payload,
        created,
      )
      .toArray()[0];
    if (row) {
      this.broadcast({
        type: "event",
        event: { seq: row.seq, kind, data, createdAt: created },
      });
    }
  }

  private events(after: number) {
    return readEvents(this.ctx.storage.sql, after);
  }

  private recentEvents() {
    return readRecentEvents(this.ctx.storage.sql);
  }

  private async syncSubagents() {
    await syncRunningSubagents(this.recoveryHost());
  }

  private recoveryHost() {
    return createRecoveryHost({
      sql: () => this.ctx.storage.sql,
      addEvent: (kind: string, data: unknown) => this.addEvent(kind, data),
      finishActivity: (id: string, status: string, note?: string) =>
        this.finishActivity(id, status, note),
      save: (message: AgentMessage) => this.save(message),
      harness: () => this.harness,
    });
  }

  private pendingSubagentResults() {
    return pendingSubagentResults(this.ctx.storage.sql);
  }

  private markSubagentsDelivered(ids: string[]) {
    markSubagentsDelivered(this.ctx.storage.sql, ids);
  }

  private async recoverRuns() {
    await recoverRunningRuns(this.recoveryHost());
  }

  private markApplied(messageId: string) {
    markApplied(this.ctx.storage.sql, messageId);
  }

  private historyPage(before?: number, limit = 30) {
    return historyPage(this.ctx.storage.sql, before, limit);
  }

  private broadcast(payload: unknown) {
    const message = JSON.stringify(payload);
    for (const connection of this.webSockets.getConnections()) {
      try {
        connection.send(message);
      } catch {
        // A disconnected connection is cleaned up by the platform.
      }
    }
  }

  private canEdit() {
    return this.agentRole === "owner" || this.agentRole === "editor";
  }

  private save(message: AgentMessage) {
    saveMessage(this.ctx.storage.sql, message);
  }

  private async startRun(runId: string, messageId: string) {
    await startRunRecord(
      this.ctx.storage.sql,
      this.env.RUN_CLOCK,
      this.docId,
      runId,
      messageId,
    );
  }

  private hasRunningRuns() {
    return hasRunningRunRows(this.ctx.storage.sql);
  }

  private hasRunningSubagents() {
    return hasRunningSubagentRows(this.ctx.storage.sql);
  }

  private async finishRun(
    runId: string,
    status: FinalAgentRunStatus,
    reason?: string,
  ): Promise<boolean> {
    return finishRunRecord(
      this.ctx.storage.sql,
      this.env.RUN_CLOCK,
      this.docId,
      runId,
      status,
      reason,
      (id, next, note) => this.finishActivity(id, next, note),
    );
  }

  private latestAssistantAfter(messageId: string) {
    return latestAssistantAfter(this.ctx.storage.sql, messageId);
  }

  private saveTimeoutReply(userMessageId: string) {
    saveTimeoutReply(this.ctx.storage.sql, userMessageId, [
      ...this.pendingActions,
      ...this.imageActions,
    ]);
  }

  private async recoverRoute() {
    await this.recoverRuns();
    await this.syncSubagents();
    return Response.json({
      running: this.hasRunningSubagents() || this.hasRunningRuns(),
    });
  }

  private turnHost() {
    return {
      env: this.env,
      sql: () => this.ctx.storage.sql,
      harness: () => this.harness,
      agentContext: () => this.agentContext,
      docId: () => this.docId,
      addActivity: (id: string, kind: string, label: string, status?: string) =>
        this.addActivity(id, kind, label, status),
      finishActivity: (id: string, status: string, note?: string) =>
        this.finishActivity(id, status, note),
      addEvent: (kind: string, data: unknown) => this.addEvent(kind, data),
      saveTimeoutReply: (id: string) => this.saveTimeoutReply(id),
    };
  }

  private async timeoutRuns() {
    await agentTimeoutRuns(this.turnHost());
  }

  private async compactContext(label?: string) {
    await agentCompactContext(this.turnHost(), label);
  }

  private async maybeCompactAfterRun(messages: readonly unknown[]) {
    await agentMaybeCompactAfterRun(this.turnHost(), messages);
  }

  private async promptInput(text: string, attachments: AgentAttachment[]) {
    return agentPromptInput(this.turnHost(), text, attachments);
  }

  private async runPrompt(input: string | readonly unknown[]) {
    return agentRunPrompt(this.turnHost(), input);
  }

  private async configureRoot() {
    await agentConfigureRoot(this.turnHost());
  }

  private resetActions() {
    this.pendingActions = [];
    this.imageActions = [];
  }

  private suggestionHost() {
    return createSuggestionHost({
      sql: () => this.ctx.storage.sql,
      boardSelected: () => this.boardSelected,
      boardSnapshot: () => this.boardSnapshot,
      models: this.models,
      save: (message: AgentMessage) => this.save(message),
      addEvent: (kind: string, data: unknown) => this.addEvent(kind, data),
      schedule: task => {
        this.ctx.waitUntil(task);
      },
    });
  }

  private publishAssistant(
    message: string,
    text: string,
    actions: IAgentAction[],
  ) {
    return publishAssistantFor(this.suggestionHost(), message, text, actions);
  }

  private async ask(
    message: string,
    context: string,
    attachments: AgentAttachment[] = [],
  ) {
    const wire = await this.prepareBoardWire(context);
    const user: AgentMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: message,
      actions: [],
      attachments,
      createdAt: Date.now(),
    };
    this.save(user);
    const runId = crypto.randomUUID();
    this.addActivity(runId, "run", "Thinking…");
    this.addEvent("run", { status: "running", runId });
    await this.startRun(runId, user.id);
    this.resetActions();
    await this.configureRoot();
    const background = this.pendingSubagentResults();
    const prompt = await this.promptInput(
      requestText(wire, message, background.text),
      attachments,
    );
    const result = await this.runPrompt(prompt);
    if (result.status === "done") {
      this.markSubagentsDelivered(background.ids);
      saveBoardState(this.ctx.storage.sql, this.boardRev, this.boardSnapshot);
    }
    const finalized = await this.finishRun(
      runId,
      result.status === "done" ? "done" : "error",
      result.reason,
    );
    this.addEvent("run", {
      status: result.status,
      reason: result.reason,
      runId,
    });
    const existing = finalized ? null : this.latestAssistantAfter(user.id);
    if (existing) return existing;
    const actions = [...this.pendingActions, ...this.imageActions];
    const text =
      result.text?.trim() || fallbackText(result.reason, actions.length);
    const assistant = this.publishAssistant(message, text, actions);
    await this.maybeCompactAfterRun(result.messages).catch(() => undefined);
    return assistant;
  }

  private subagentHost() {
    return createSubagentHost({
      sql: () => this.ctx.storage.sql,
      addEvent: (kind: string, data: unknown) => this.addEvent(kind, data),
      addActivity: (id: string, kind: string, label: string, status?: string) =>
        this.addActivity(id, kind, label, status),
      finishActivity: (id: string, status: string, note?: string) =>
        this.finishActivity(id, status, note),
      boardWire: () => this.boardWire,
      harness: () => this.harness,
    });
  }

  private async spawn(
    args: unknown,
    api: Parameters<ToolRegistration["execute"]>[1],
    context: Context,
  ) {
    return spawnAgent(this.subagentHost(), args, context);
  }

  private async delegate(
    args: unknown,
    api: Parameters<ToolRegistration["execute"]>[1],
    context: Context,
  ) {
    return delegateAgent(this.subagentHost(), args, api, context);
  }

  private routeHost() {
    return {
      deepseekReady: () => Boolean(this.env.DEEPSEEK_API_KEY),
      ask: (message: string, context: string, attachments: AgentAttachment[]) =>
        this.ask(message, context, attachments),
      sql: () => this.ctx.storage.sql,
      recoverRuns: () => this.recoverRuns(),
      syncSubagents: () => this.syncSubagents(),
      historyPage: (before: number | undefined, limit: number) =>
        this.historyPage(before, limit),
      activity: () => this.activity(),
      recentEvents: () => this.recentEvents(),
      save: (message: AgentMessage) => this.save(message),
      addEvent: (kind: string, data: unknown) => this.addEvent(kind, data),
      steerSession: (message: string) => this.harness.session().steer(message),
      abortHarness: () => this.harness.abort(),
      finishActivity: (id: string, status: string, note?: string) =>
        this.finishActivity(id, status, note),
      markApplied: (id: string) => this.markApplied(id),
      recoverRoute: () => this.recoverRoute(),
      timeoutRuns: () => this.timeoutRuns(),
      compactContext: () => this.compactContext(),
    };
  }

  async onRequest(request: Request): Promise<Response> {
    this.docId = request.headers.get("x-uikit-doc-id");
    this.agentRole = request.headers.get("x-uikit-role");
    return handleAgentRequest(this.routeHost(), request);
  }
}
