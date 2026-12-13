import { BOARD_SKILLS, SYSTEM_PROMPT } from "./agent/prompts";
import {
  boardCodeDefinition,
  boardCommentsDefinition,
  boardOutlineDefinition,
  boardReadDefinition,
  boardRegionDefinition,
  boardSearchDefinition,
  delegateDefinition,
  editBoardDefinition,
  insertIconDefinition,
  insertImageDefinition,
  memoryDefinition,
  recallDefinition,
  searchImagesDefinition,
  shellDefinition,
  spawnDefinition,
  spriteSkillDefinition,
  startPreviewDefinition,
} from "./agent/tool-schemas";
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
  SubmissionSettled,
  type SettledSubmissionRecord,
  type ToolRegistration,
} from "@earendil-works/pi-durable";
import type { AssistantMessage } from "@earendil-works/pi-ai";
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
import { parsePageQuery } from "./pagination";
import {
  boardOutline,
  boardRead,
  boardRegion,
  boardSearch,
  parseAgentBoardContext,
  readBoardCode,
} from "./board-sense";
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
  parsePromptInput,
  requestText,
  suggestionContext,
  toolText,
  withBoardContext,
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
  runningRunRows,
  startRunRecord,
} from "./agent/runs";
import {
  appOrigin,
  insertImageResult,
  searchImages,
} from "./agent/tools/images";
import { insertIconResult } from "./agent/tools/icons";
import { readBoardComments } from "./agent/tools/comments";
import { recall, remember } from "./agent/tools/memory";
import { startPreviewResult } from "./agent/tools/preview";
import { shellResult } from "./agent/tools/shell";
import { spriteSkillResult } from "./agent/tools/sprite";
import { jsonResult, missingBoardResult } from "./agent/tools/result";
import { credentialStore } from "./agent/credentials";
import { COMPACTION_SETTINGS } from "./agent/compaction";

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
      tools: [
        this.editTool(),
        this.searchImagesTool(),
        this.insertImageTool(),
        this.insertIconTool(),
        this.shellTool(),
        this.startPreviewTool(),
        this.delegateTool(),
        this.spawnTool(),
        this.memoryTool(),
        this.recallTool(),
        this.boardOutlineTool(),
        this.boardReadTool(),
        this.boardSearchTool(),
        this.boardRegionTool(),
        this.boardCodeTool(),
        this.boardCommentsTool(),
        this.spriteSkillTool(),
      ],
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

  private editTool(): ToolRegistration {
    return {
      ...editBoardDefinition,
      execute: async args => this.propose(args),
    };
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

  private boardOutlineTool(): ToolRegistration {
    return {
      ...boardOutlineDefinition,
      execute: async args => {
        const board = await this.currentBoard();
        if (!board) return missingBoardResult();
        const limit = Number((args as { limit?: number }).limit ?? 30);
        return jsonResult({
          rev: this.boardRev,
          queued: this.pendingActions.length,
          ...boardOutline(
            board,
            { selected: this.boardSelected, viewport: this.boardViewport },
            limit,
          ),
        });
      },
    };
  }

  private boardReadTool(): ToolRegistration {
    return {
      ...boardReadDefinition,
      execute: async args => {
        const board = await this.currentBoard();
        if (!board) return missingBoardResult();
        const input = args as { ids?: string[]; fields?: string[] };
        return jsonResult(
          boardRead(
            board,
            input.ids?.length ? input.ids : this.boardSelected,
            input.fields,
          ),
        );
      },
    };
  }

  private boardSearchTool(): ToolRegistration {
    return {
      ...boardSearchDefinition,
      execute: async args => {
        const board = await this.currentBoard();
        if (!board) return missingBoardResult();
        const input = args as { query: string; limit?: number };
        return jsonResult(boardSearch(board, input.query, input.limit));
      },
    };
  }

  private boardRegionTool(): ToolRegistration {
    return {
      ...boardRegionDefinition,
      execute: async args => {
        const board = await this.currentBoard();
        if (!board) return missingBoardResult();
        const input = args as {
          x: number;
          y: number;
          width: number;
          height: number;
          limit?: number;
        };
        return jsonResult(boardRegion(board, input, input.limit));
      },
    };
  }

  private boardCodeTool(): ToolRegistration {
    return {
      ...boardCodeDefinition,
      execute: async args => {
        const board = await this.currentBoard();
        if (!board) return missingBoardResult();
        const input = args as {
          id: string;
          startLine?: number;
          endLine?: number;
        };
        const page = readBoardCode(
          board,
          input.id,
          input.startLine,
          input.endLine,
        );
        return page
          ? jsonResult(page)
          : {
              output: [
                {
                  type: "text" as const,
                  text: `No code block ${input.id}.`,
                },
              ],
              isError: true,
            };
      },
    };
  }

  private boardCommentsTool(): ToolRegistration {
    return {
      ...boardCommentsDefinition,
      execute: async args => this.boardComments(args),
    };
  }

  private async boardComments(args: unknown) {
    const data = await readBoardComments(this.env.DB, this.docId, args);
    return data ? jsonResult(data) : missingBoardResult();
  }

  private memoryTool(): ToolRegistration {
    return {
      ...memoryDefinition,
      execute: async args => remember(this.ctx.storage.sql, args),
    };
  }

  private recallTool(): ToolRegistration {
    return {
      ...recallDefinition,
      execute: async args => recall(this.ctx.storage.sql, args),
    };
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

  private startPreviewTool(): ToolRegistration {
    return {
      ...startPreviewDefinition,
      execute: async args => this.startPreview(args),
    };
  }

  private async startPreview(args: unknown) {
    return startPreviewResult(this.env, this.docId, this.canEdit(), args);
  }

  private spawnTool(): ToolRegistration {
    return {
      ...spawnDefinition,
      execute: async (args, api, context) => this.spawn(args, api, context),
    };
  }

  private startBackground(
    sessionId: string,
    id: string,
    title: string,
    task: string,
  ) {
    void this.harness
      .session(sessionId)
      .prompt(task)
      .then(result => {
        const status = result.status === "done" ? "done" : "error";
        const text = result.text ?? "";
        this.ctx.storage.sql.exec(
          "UPDATE agent_subagents SET status = ?, result = ?, updated_at = ? WHERE id = ?",
          status,
          text.slice(0, 20_000),
          Date.now(),
          id,
        );
        this.addEvent("subagent", {
          id,
          title,
          status,
          result: text.slice(0, 2_000),
        });
      })
      .catch(() => {
        this.ctx.storage.sql.exec(
          "UPDATE agent_subagents SET status = 'error', updated_at = ? WHERE id = ?",
          Date.now(),
          id,
        );
        this.addEvent("subagent", { id, title, status: "error" });
      });
  }

  private async createSubagentConversation(context: Context) {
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
  }

  private async spawn(
    args: unknown,
    api: Parameters<ToolRegistration["execute"]>[1],
    context: Context,
  ) {
    const task = String((args as { task?: unknown }).task ?? "").trim();
    if (!task) {
      return {
        output: [{ type: "text" as const, text: "A task is required." }],
        isError: true,
      };
    }
    const title = String(
      (args as { title?: unknown }).title ?? task.slice(0, 80),
    );
    const id = crypto.randomUUID();
    const now = Date.now();
    const child = await this.createSubagentConversation(context);
    this.ctx.storage.sql.exec(
      "INSERT INTO agent_subagents (id, title, session_id, status, result, created_at, updated_at) VALUES (?, ?, ?, 'running', '', ?, ?)",
      id,
      title,
      String(child.id),
      now,
      now,
    );
    this.addEvent("subagent", { id, title, status: "running" });
    this.startBackground(
      String(child.id),
      id,
      title,
      withBoardContext(this.boardWire, task),
    );
    return {
      output: [
        {
          type: "text" as const,
          text: `Started background subagent ${id}. Continue the conversation; its result will appear in activity.`,
        },
      ],
    };
  }

  private delegateTool(): ToolRegistration {
    return {
      ...delegateDefinition,
      execute: async (args, api, context) => this.delegate(args, api, context),
    };
  }

  private async delegate(
    args: unknown,
    api: Parameters<ToolRegistration["execute"]>[1],
    context: Context,
  ) {
    const task = String((args as { task?: unknown }).task ?? "").trim();
    if (!task) {
      return {
        output: [{ type: "text" as const, text: "A task is required." }],
        isError: true,
      };
    }
    const eventId = `subagent:${api.taskId}`;
    const signal = await api.readSignal(SubmissionSettled, "answered", context);
    if (signal?.kind === "value") {
      return this.finishChild(signal.value, eventId, api, context);
    }
    const conversation = await this.startChild(api, context);
    if (!conversation) {
      return {
        output: [{ type: "text" as const, text: "Could not start subagent." }],
        isError: true,
      };
    }
    this.addActivity(eventId, "subagent", `Delegated: ${task}`);
    await conversation.submit(
      {
        type: "input",
        content: withBoardContext(this.boardWire, task),
        requestId: `subagent:${api.taskId}`,
        notify: { taskId: api.taskId, key: "answered" },
      },
      context,
    );
    return {
      kind: "sleep" as const,
      signals: [SubmissionSettled.key("answered")],
    };
  }

  private async startChild(
    api: Parameters<ToolRegistration["execute"]>[1],
    context: Context,
  ) {
    const child = await api.commit(async tx => {
      const existing = (
        await tx.scanConversations({ ownerTaskId: api.taskId }, 1)
      ).items[0];
      if (existing) return existing.id;
      const created = await tx.createConversation({
        ownership: { kind: "task", taskId: api.taskId },
      });
      return created.id;
    }, context);
    return api.conversation(child, context);
  }

  private async finishChild(
    settled: SettledSubmissionRecord,
    eventId: string,
    api: Parameters<ToolRegistration["execute"]>[1],
    context: Context,
  ) {
    if (settled.status !== "done" || settled.type === "write") {
      this.finishActivity(eventId, "error");
      return {
        output: [
          {
            type: "text" as const,
            text: `Subagent ended: ${settled.status}`,
          },
        ],
        isError: true,
      };
    }
    const entry = await api.commit(tx => tx.entry(settled.answer), context);
    const message = entry?.model?.[0] as AssistantMessage | undefined;
    this.finishActivity(eventId, "done");
    const text =
      message?.content
        .filter(part => part.type === "text")
        .map(part => (part.type === "text" ? part.text : ""))
        .join("\n") || "Subagent completed.";
    return { output: [{ type: "text" as const, text }] };
  }

  private shellTool(): ToolRegistration {
    return {
      ...shellDefinition,
      execute: async args => this.shell(args),
    };
  }

  private async shell(args: unknown) {
    return shellResult(this.env, this.docId, this.canEdit(), args);
  }

  private spriteSkillTool(): ToolRegistration {
    return {
      ...spriteSkillDefinition,
      execute: async args => this.spriteSkill(args),
    };
  }

  private async spriteSkill(args: unknown) {
    return spriteSkillResult(this.env, this.docId, args);
  }

  private searchImagesTool(): ToolRegistration {
    return {
      ...searchImagesDefinition,
      execute: async args => this.searchImages(args),
    };
  }

  private async searchImages(args: unknown) {
    return searchImages(args, appOrigin(this.env));
  }

  private insertIconTool(): ToolRegistration {
    return {
      ...insertIconDefinition,
      execute: async args => this.insertIcon(args),
    };
  }

  private async insertIcon(args: unknown) {
    const { result, action } = await insertIconResult(
      this.env,
      this.docId,
      this.canEdit(),
      args,
    );
    if (action) this.imageActions.push(action);
    return result;
  }

  private insertImageTool(): ToolRegistration {
    return {
      ...insertImageDefinition,
      execute: async args => this.insertImage(args),
    };
  }

  private async insertImage(args: unknown) {
    const { result, action } = await insertImageResult(
      this.env,
      this.docId,
      this.canEdit(),
      args,
    );
    if (action) this.imageActions.push(action);
    return result;
  }

  private async prompt(request: Request): Promise<Response> {
    if (!this.env.DEEPSEEK_API_KEY) {
      return Response.json(
        { error: "DeepSeek is not configured" },
        { status: 503 },
      );
    }
    const body = (await request.json().catch(() => null)) as {
      message?: string;
      context?: string;
    } | null;
    const prompt = parsePromptInput(body);
    if (prompt instanceof Response) return prompt;
    try {
      const reply = await this.ask(
        prompt.message,
        prompt.context,
        prompt.attachments,
      );
      return Response.json({ message: reply });
    } catch (error) {
      console.error(error instanceof Error ? error.stack : error);
      return Response.json({ error: "Agent request failed" }, { status: 502 });
    }
  }

  private async handleGet(url: URL) {
    await this.recoverRuns();
    await this.syncSubagents();
    const { before, limit } = parsePageQuery(url);
    const subagents = this.ctx.storage.sql
      .exec<{
        id: string;
        title: string;
        status: string;
        result: string;
        updated_at: number;
      }>(
        "SELECT id, title, status, result, updated_at FROM agent_subagents ORDER BY created_at ASC LIMIT 50",
      )
      .toArray()
      .map(row => ({
        id: row.id,
        title: row.title,
        status: row.status,
        result: row.result,
        updatedAt: row.updated_at,
      }));
    return Response.json({
      ...this.historyPage(before, limit),
      activity: this.activity(),
      subagents,
      events: this.recentEvents(),
    });
  }

  private async steer(request: Request) {
    const body = (await request.json().catch(() => null)) as {
      message?: string;
    } | null;
    const message = body?.message?.trim();
    if (!message) {
      return Response.json({ error: "Message required" }, { status: 400 });
    }
    const user: AgentMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: message,
      actions: [],
      createdAt: Date.now(),
    };
    this.save(user);
    this.addEvent("steer", { message });
    await this.harness.session().steer(message);
    return Response.json({ ok: true, message: user });
  }

  private acknowledgeApplied(path: string) {
    const messageId = path.slice("/messages/".length, -"/applied".length);
    this.markApplied(messageId);
    return Response.json({ ok: true });
  }

  private async abortRuns() {
    const running = runningRunRows(this.ctx.storage.sql);
    await this.harness.abort();
    for (const run of running) {
      this.ctx.storage.sql.exec(
        "UPDATE agent_runs SET status = 'aborted' WHERE id = ? AND status = 'running'",
        run.id,
      );
      this.finishActivity(run.id, "aborted", "Stopped by user");
    }
    this.addEvent("run", { status: "aborted" });
  }

  private async handlePost(request: Request, path: string) {
    if (path === "/abort") {
      await this.abortRuns();
      return Response.json({ ok: true });
    }
    if (path === "/steer") {
      return this.steer(request);
    }
    if (path.startsWith("/messages/") && path.endsWith("/applied")) {
      return this.acknowledgeApplied(path);
    }
    if (path === "/recover") {
      return this.recoverRoute();
    }
    if (path === "/timeout") {
      await this.timeoutRuns();
      return Response.json({ ok: true });
    }
    if (path === "/compact") {
      await this.compactContext();
      return Response.json({ ok: true });
    }
    return this.prompt(request);
  }

  async onRequest(request: Request): Promise<Response> {
    this.docId = request.headers.get("x-uikit-doc-id");
    this.agentRole = request.headers.get("x-uikit-role");
    const url = new URL(request.url);
    if (request.method === "GET") return this.handleGet(url);
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    return this.handlePost(request, url.pathname);
  }
}
