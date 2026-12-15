import type { Context } from "@earendil-works/chord/context";
import type { createModels } from "@earendil-works/pi-ai/models";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import type { PiHarness } from "agents/harness/pi";
import type { IAgentAction } from "@uikit/protocol";
import type { IAgentAttachment } from "../attachments";
import type { AgentMessage } from "./messages";
import type { AgentActivityStatus } from "./status";
import { AgentCore, type IAgentCoreDeps } from "./core";
import {
  captureBoardBoundary,
  currentBoard,
  prepareBoardWire,
} from "./board-loader";
import {
  createRecoveryHost,
  createSubagentHost,
  createSuggestionHost,
} from "./host-adapters";
import { createAgentTools } from "./tool-factories";
import { delegateAgent, spawnAgent } from "./subagent-tools";
import { handleAgentRequest } from "./routes";
import { recoverRunningRuns, syncRunningSubagents } from "./recovery";
import { publishAssistant as publishAssistantFor } from "./suggestions-runtime";
import { askAgent } from "./turn-ask";
import {
  agentCompactContext,
  agentConfigureRoot,
  agentMaybeCompactAfterRun,
  agentPromptInput,
  agentRunPrompt,
  agentTimeoutRuns,
} from "./turn-runtime";

export type IAgentServiceDeps = IAgentCoreDeps & {
  models: ReturnType<typeof createModels>;
  harness: () => PiHarness;
};

export class AgentService extends AgentCore {
  private readonly models: ReturnType<typeof createModels>;
  private readonly harness: () => PiHarness;

  constructor(deps: IAgentServiceDeps) {
    super(deps);
    this.models = deps.models;
    this.harness = deps.harness;
  }

  private recoveryHost() {
    return createRecoveryHost({
      sql: this.sql,
      addEvent: (kind, data) => this.addEvent(kind, data),
      finishActivity: (id, status, note) =>
        this.finishActivity(id, status, note),
      save: message => this.save(message),
      harness: this.harness,
    });
  }

  private async syncSubagents() {
    await syncRunningSubagents(this.recoveryHost());
  }

  private async recoverRuns() {
    await recoverRunningRuns(this.recoveryHost());
  }

  private turnHost() {
    return {
      env: this.env,
      sql: this.sql,
      harness: this.harness,
      agentContext: () => this.agentContext,
      docId: () => this.docId,
      addActivity: (
        id: string,
        kind: string,
        label: string,
        status?: AgentActivityStatus,
      ) => this.addActivity(id, kind, label, status),
      finishActivity: (
        id: string,
        status: AgentActivityStatus,
        note?: string,
      ) => this.finishActivity(id, status, note),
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

  private async promptInput(text: string, attachments: IAgentAttachment[]) {
    return agentPromptInput(this.turnHost(), text, attachments);
  }

  private async runPrompt(input: string | readonly unknown[]) {
    return agentRunPrompt(this.turnHost(), input);
  }

  private async configureRoot() {
    await agentConfigureRoot(this.turnHost());
  }

  private suggestionHost() {
    return createSuggestionHost({
      sql: this.sql,
      boardSelected: () => this.boardSelected,
      boardSnapshot: () => this.boardSnapshot,
      models: this.models,
      save: message => this.save(message),
      addEvent: (kind, data) => this.addEvent(kind, data),
      schedule: task => this.scheduleTask(task),
    });
  }

  private publishAssistant(
    message: string,
    text: string,
    actions: IAgentAction[],
  ) {
    return publishAssistantFor(this.suggestionHost(), message, text, actions);
  }

  private askHost() {
    return {
      prepareBoardWire: (context: string) =>
        prepareBoardWire(this.boardHost(), context),
      save: (message: AgentMessage) => this.save(message),
      addActivity: (
        id: string,
        kind: string,
        label: string,
        status?: AgentActivityStatus,
      ) => this.addActivity(id, kind, label, status),
      addEvent: (kind: string, data: unknown) => this.addEvent(kind, data),
      startRun: (runId: string, messageId: string) =>
        this.startRun(runId, messageId),
      resetActions: () => this.resetActions(),
      configureRoot: () => this.configureRoot(),
      pendingSubagentResults: () => this.pendingSubagentResults(),
      promptInput: (text: string, attachments: IAgentAttachment[]) =>
        this.promptInput(text, attachments),
      runPrompt: (input: string | readonly unknown[]) => this.runPrompt(input),
      markSubagentsDelivered: (ids: string[]) =>
        this.markSubagentsDelivered(ids),
      saveBoardState: () => {
        if (this.boardSnapshot) {
          this.sql().exec(
            `INSERT INTO agent_board_state (id, rev, snapshot, updated_at)
             VALUES (1, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               rev = excluded.rev,
               snapshot = excluded.snapshot,
               updated_at = excluded.updated_at`,
            this.boardRev,
            JSON.stringify(this.boardSnapshot),
            Date.now(),
          );
        }
      },
      finishRun: (runId: string, status: "done" | "error", reason?: string) =>
        this.finishRun(runId, status, reason),
      latestAssistantAfter: (id: string) => this.latestAssistantAfter(id),
      pendingActions: () => this.allActions(),
      publishAssistant: (
        message: string,
        text: string,
        actions: IAgentAction[],
      ) => this.publishAssistant(message, text, actions),
      maybeCompactAfterRun: (messages: readonly unknown[]) =>
        this.maybeCompactAfterRun(messages),
    };
  }

  private async ask(
    message: string,
    context: string,
    attachments: IAgentAttachment[] = [],
  ) {
    return askAgent(this.askHost(), message, context, attachments);
  }

  private subagentHost() {
    return createSubagentHost({
      sql: this.sql,
      addEvent: (kind, data) => this.addEvent(kind, data),
      addActivity: (id, kind, label, status) =>
        this.addActivity(id, kind, label, status),
      finishActivity: (id, status, note) =>
        this.finishActivity(id, status, note),
      boardWire: () => this.boardWire,
      harness: this.harness,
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

  agentTools() {
    return createAgentTools({
      env: this.env,
      docId: () => this.docId,
      sql: this.sql,
      currentBoard: () => currentBoard(this.boardHost()),
      boardRev: () => this.boardRev,
      pendingActions: () => this.pendingActions,
      sense: () => ({
        selected: this.boardSelected,
        viewport: this.boardViewport,
      }),
      canEdit: () => this.canEdit(),
      onImageAction: action => {
        this.pushImageAction(action);
      },
      propose: args => this.propose(args),
      spawn: (args, api, context) => this.spawn(args, api, context),
      delegate: (args, api, context) => this.delegate(args, api, context),
    });
  }

  private async recoverRoute() {
    await this.recoverRuns();
    await this.syncSubagents();
    return Response.json({
      running: this.hasRunningSubagents() || this.hasRunningRuns(),
    });
  }

  private routeHost() {
    return {
      deepseekReady: () => Boolean(this.env.DEEPSEEK_API_KEY),
      ask: (
        message: string,
        context: string,
        attachments: IAgentAttachment[],
      ) => this.ask(message, context, attachments),
      sql: this.sql,
      recoverRuns: () => this.recoverRuns(),
      syncSubagents: () => this.syncSubagents(),
      historyPage: (before: number | undefined, limit: number) =>
        this.historyPage(before, limit),
      activity: () => this.activity(),
      recentEvents: () => this.recentEvents(),
      save: (message: AgentMessage) => this.save(message),
      addEvent: (kind: string, data: unknown) => this.addEvent(kind, data),
      steerSession: (message: string) =>
        this.harness().session().steer(message),
      abortHarness: () => this.harness().abort(),
      finishActivity: (
        id: string,
        status: AgentActivityStatus,
        note?: string,
      ) => this.finishActivity(id, status, note),
      markApplied: (id: string) => this.markApplied(id),
      recoverRoute: () => this.recoverRoute(),
      timeoutRuns: () => this.timeoutRuns(),
      compactContext: () => this.compactContext(),
    };
  }

  captureBoundary(reason: string) {
    captureBoardBoundary(this.boardHost(), reason);
  }

  async handleRequest(request: Request): Promise<Response> {
    this.docId = request.headers.get("x-uikit-doc-id");
    this.agentRole = request.headers.get("x-uikit-role");
    return handleAgentRequest(this.routeHost(), request);
  }
}
