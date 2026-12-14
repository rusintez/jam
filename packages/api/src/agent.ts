import { BOARD_SKILLS, SYSTEM_PROMPT } from "./agent/prompts";
import { DurableObject } from "cloudflare:workers";
import { createModels } from "@earendil-works/pi-ai/models";
import { deepseekProvider } from "@earendil-works/pi-ai/providers/deepseek";
import {
  CompactionTask,
  createRegistry,
  GenerationTask,
  ToolTask,
  Harness,
  hook,
  type ToolRegistration,
} from "@earendil-works/pi-durable";
import { PiHarness, skills as piSkills } from "agents/harness/pi";
import { webSearchTool } from "agents/websearch/pi";
import { createWebSearchSource } from "./web-search";
import { webFetchTool } from "agents/webfetch/pi";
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
import {
  addsBoardObjects,
  fallbackSuggestionList,
  parseSuggestionList,
} from "./suggestions";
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
import {
  buildPromptInput,
  fallbackText,
  requestText,
  suggestionContext,
  toolText,
} from "./agent/context";

import {
  assistantMessage,
  lastAssistantText,
  recoverFromEntries,
  type AgentMessage,
} from "./agent/messages";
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
  expiredRunRows,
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
    this.installBoardTools();
    this.webSockets = this.createWebSockets();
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

  private createWebSockets() {
    return new WebSockets({
      handlers: {
        onConnect: connection => {
          for (const event of this.events(0)) {
            connection.send(JSON.stringify({ type: "event", event }));
          }
        },
        onMessage: (connection, message) => {
          if (typeof message !== "string") return false;
          try {
            const data = JSON.parse(message) as { after?: number };
            if (typeof data.after === "number") {
              for (const event of this.events(data.after)) {
                connection.send(JSON.stringify({ type: "event", event }));
              }
            }
          } catch {
            // Ignore malformed client frames.
          }
          return true;
        },
      },
    });
  }

  private installBoardTools() {
    this.registry.install({
      name: "web",
      tools: [
        webSearchTool({
          source: createWebSearchSource(this.env.AI),
          limit: 5,
          timeoutMs: 25_000,
        }),
        webFetchTool({ binding: this.env.AI }),
      ],
    });
    this.registry.install({
      name: "compaction-memory",
      hooks: [
        hook(CompactionTask, {
          beforeCompact: (compaction, _api, _context) => {
            this.captureBoardBoundary(compaction.reason);
            return undefined;
          },
        }),
      ],
    });
    this.installAgentHooks();
    this.registry.install({
      name: "board",
      sections: [{ key: "preamble", render: () => SYSTEM_PROMPT, tag: false }],
      tools: this.agentTools(),
    });
  }

  private installAgentHooks() {
    this.registry.install({
      name: "agent-events",
      hooks: [
        hook(GenerationTask, {
          afterResponse: message => {
            const text = message.content
              .filter(part => part.type === "thinking")
              .map(part => (part.type === "thinking" ? part.thinking : ""))
              .join("\n");
            if (text) this.addEvent("reasoning", { text });
            return undefined;
          },
        }),
        hook(ToolTask, {
          beforeTool: call => {
            this.addEvent("tool", {
              callId: call.id,
              name: call.name,
              status: "running",
              input: call.arguments,
            });
            return undefined;
          },
          afterTool: (call, result) => {
            this.addEvent("tool", {
              callId: call.id,
              name: call.name,
              status: result.isError ? "error" : "done",
              output: toolText(result.output),
            });
            return result;
          },
        }),
      ],
    });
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
    const rows = this.ctx.storage.sql
      .exec<{ id: string; session_id: string }>(
        "SELECT id, session_id FROM agent_subagents WHERE status = 'running' AND session_id IS NOT NULL AND created_at <= ? LIMIT 10",
        Date.now() - 20_000,
      )
      .toArray();
    for (const row of rows) {
      const session = this.harness.session(row.session_id);
      if (await session.busy().catch(() => true)) continue;
      const text = lastAssistantText(await session.messages());
      if (!text) continue;
      this.ctx.storage.sql.exec(
        "UPDATE agent_subagents SET status = 'done', result = ?, updated_at = ? WHERE id = ? AND status = 'running'",
        text.slice(0, 20_000),
        Date.now(),
        row.id,
      );
      this.addEvent("subagent", {
        id: row.id,
        status: "done",
        result: text.slice(0, 2_000),
      });
    }
  }

  private pendingSubagentResults() {
    return pendingSubagentResults(this.ctx.storage.sql);
  }

  private markSubagentsDelivered(ids: string[]) {
    markSubagentsDelivered(this.ctx.storage.sql, ids);
  }

  private async recoverRuns() {
    const run = this.ctx.storage.sql
      .exec<{ id: string; message_id: string }>(
        "SELECT id, message_id FROM agent_runs WHERE status = 'running' AND started_at <= ? ORDER BY started_at DESC LIMIT 1",
        Date.now() - 20_000,
      )
      .toArray()[0];
    if (!run) return;
    if (await this.harness.session().busy()) return;
    const entries = await this.harness.session().messages();
    const recovered = recoverFromEntries(entries);
    if (!recovered) return;
    const hasReply = this.ctx.storage.sql
      .exec<{ id: string }>(
        "SELECT id FROM agent_messages WHERE role = 'assistant' AND created_at > (SELECT created_at FROM agent_messages WHERE id = ?) LIMIT 1",
        run.message_id,
      )
      .toArray()[0];
    if (hasReply) return;
    this.save({
      id: crypto.randomUUID(),
      role: "assistant",
      text: recovered.text,
      actions: recovered.actions,
      applied: false,
      createdAt: Date.now(),
    });
    this.ctx.storage.sql.exec(
      "UPDATE agent_runs SET status = 'recovered' WHERE id = ?",
      run.id,
    );
    this.finishActivity(run.id, "done", "Recovered after restart");
    this.addEvent("run", {
      status: "recovered",
      runId: run.id,
    });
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

  private async timeoutRuns() {
    const expired = expiredRunRows(this.ctx.storage.sql, Date.now());
    if (!expired.length) return;
    await this.harness.abort();
    for (const run of expired) {
      this.ctx.storage.sql.exec(
        "UPDATE agent_runs SET status = 'timeout' WHERE id = ?",
        run.id,
      );
      this.finishActivity(run.id, "error", "60-minute wall-clock limit");
      this.saveTimeoutReply(run.message_id);
    }
  }

  private async compactContext(label = "Compacting context…") {
    if (!this.agentContext) return;
    const pi = await this.harness.pi();
    const root = await pi.root(this.agentContext);
    const eventId = `compaction:${crypto.randomUUID()}`;
    this.addActivity(eventId, "compaction", label);
    const taskId = await root.compact(
      "Preserve board goals, decisions, constraints, unresolved questions, object IDs, memory entries, and applied-action outcomes. Drop raw tool output and fetched page text.",
      this.agentContext,
    );
    void pi
      .waitForTask(taskId, this.agentContext)
      .then(() => this.finishActivity(eventId, "done"))
      .catch(() => this.finishActivity(eventId, "error"));
  }

  private async maybeCompactAfterRun(messages: readonly unknown[]) {
    if (!this.agentContext) return;
    const chars = messages.reduce(
      (total: number, message) => total + JSON.stringify(message).length,
      0,
    );
    if (chars < 600_000) return;
    await this.compactContext("Compacting after run…");
  }

  private async promptInput(text: string, attachments: AgentAttachment[]) {
    if (!this.docId) return text;
    return buildPromptInput(this.env.WORKSPACES, this.docId, text, attachments);
  }

  private async runPrompt(input: string | readonly unknown[]) {
    const watch = await this.harness
      .session()
      .watch()
      .catch(() => null);
    let lastText = "";
    let lastThinking = "";
    watch?.start(async call => {
      if (call.kind !== "value") return;
      const live = call.value.docs["pi.live"] as
        | { generation?: { message?: { content?: unknown[] } } }
        | undefined;
      const content = live?.generation?.message?.content;
      if (!Array.isArray(content)) return;
      const text = content
        .filter(part => (part as { type?: string }).type === "text")
        .map(part => String((part as { text?: string }).text ?? ""))
        .join("");
      const thinking = content
        .filter(part => (part as { type?: string }).type === "thinking")
        .map(part => String((part as { thinking?: string }).thinking ?? ""))
        .join("");
      if (text === lastText && thinking === lastThinking) return;
      lastText = text;
      lastThinking = thinking;
      this.addEvent("delta", { text, thinking });
    });
    try {
      return await this.harness.prompt(
        input as Parameters<typeof this.harness.prompt>[0],
      );
    } finally {
      await watch?.stop();
    }
  }

  private resetActions() {
    this.pendingActions = [];
    this.imageActions = [];
  }

  private async configureRoot() {
    if (!this.agentContext) return;
    const pi = await this.harness.pi();
    const root = await pi.root(this.agentContext);
    await root.configure(
      {
        model: { provider: "deepseek", modelId: "deepseek-flash" },
        maxTurns: 200,
        tools: null,
        modelTools: null,
      },
      this.agentContext,
    );
  }

  private fallbackSuggestions(actions: IAgentAction[] = []) {
    return fallbackSuggestionList(
      this.boardSelected.length > 0,
      Boolean(this.boardSnapshot?.doc.order.length) ||
        addsBoardObjects(actions),
    );
  }

  private async nextSuggestions(message: string, reply: string) {
    const fallback = fallbackSuggestionList(
      this.boardSelected.length > 0,
      Boolean(this.boardSnapshot?.doc.order.length),
    );
    const model = this.models.getModel("deepseek", "deepseek-flash");
    if (!model) return fallback;
    const context = suggestionContext(this.boardSnapshot, this.boardSelected);
    try {
      const result = await this.models.complete(
        model,
        {
          systemPrompt:
            "You generate next-step chips for a whiteboard copilot. Return ONLY a JSON array of exactly 3 strings. Each chip must be 2-7 words, specific to the current user request, assistant reply, and board. Never use generic filler like 'Tell me more'.",
          messages: [
            {
              role: "user",
              content: `Board: ${context}

User request: ${message.slice(0, 2_000)}

Assistant reply: ${reply.slice(0, 4_000)}`,
              timestamp: Date.now(),
            },
          ],
        },
        {
          maxTokens: 180,
          temperature: 0.5,
          // Suggestion chips are nice-to-have; do not hold the reply for them.
          signal: AbortSignal.timeout(4_000),
        },
      );
      const text = result.content
        .filter(part => part.type === "text")
        .map(part => (part.type === "text" ? part.text : ""))
        .join("");
      const suggestions = parseSuggestionList(text);
      return suggestions.length ? suggestions : fallback;
    } catch {
      return fallback;
    }
  }

  private async refreshSuggestions(id: string, message: string, reply: string) {
    try {
      const suggestions = await this.nextSuggestions(message, reply);
      const existing = this.ctx.storage.sql
        .exec<{ suggestions: string }>(
          "SELECT suggestions FROM agent_messages WHERE id = ?",
          id,
        )
        .toArray()[0];
      if (existing?.suggestions === JSON.stringify(suggestions)) return;
      this.ctx.storage.sql.exec(
        "UPDATE agent_messages SET suggestions = ? WHERE id = ?",
        JSON.stringify(suggestions),
        id,
      );
      this.addEvent("suggestions", { messageId: id, suggestions });
    } catch {
      // Chips are optional; the reply already has its fallback set.
    }
  }

  private publishAssistant(
    message: string,
    text: string,
    actions: IAgentAction[],
  ) {
    const assistant = assistantMessage(
      text,
      actions,
      this.fallbackSuggestions(actions),
    );
    this.save(assistant);
    this.ctx.waitUntil(this.refreshSuggestions(assistant.id, message, text));
    return assistant;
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
    return {
      sql: () => this.ctx.storage.sql,
      addEvent: (kind: string, data: unknown) => this.addEvent(kind, data),
      addActivity: (id: string, kind: string, label: string, status?: string) =>
        this.addActivity(id, kind, label, status),
      finishActivity: (id: string, status: string, note?: string) =>
        this.finishActivity(id, status, note),
      boardWire: () => this.boardWire,
      runSession: (sessionId: string, task: string) =>
        this.harness.session(sessionId).prompt(task),
      createConversation: async (context: Context) => {
        const pi = await this.harness.pi();
        return pi.createConversation(
          {
            ownership: { kind: "ownerless" },
            agent: {
              model: { provider: "deepseek", modelId: "deepseek-flash" },
              maxTurns: 200,
              tools: null,
              modelTools: null,
            },
          },
          context,
        );
      },
    };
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
