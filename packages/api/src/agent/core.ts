import {
  zAgentActions,
  type IAgentAction,
  type IBoardSnapshot,
} from "@uikit/protocol";
import { eventPayload } from "../events";
import type { Env } from "../env";
import type { IAgentAttachment } from "../attachments";
import type { FinalAgentRunStatus } from "../agent-run-state";
import type { AgentActivityStatus } from "./status";
import type { IBoardLoaderHost } from "./board-loader";
import type { AgentMessage } from "./messages";
import {
  activity,
  historyPage,
  latestAssistantAfter,
  markApplied,
  saveMessage,
  saveTimeoutReply,
} from "./store";
import { readEvents, readRecentEvents } from "./event-store";
import { markSubagentsDelivered, pendingSubagentResults } from "./subagents";
import {
  finishRunRecord,
  hasRunningRunRows,
  hasRunningSubagentRows,
  startRunRecord,
} from "./runs";

type SqlStorage = DurableObjectState["storage"]["sql"];

export type IAgentCoreDeps = {
  env: Env;
  sql: () => SqlStorage;
  broadcast: (payload: unknown) => void;
  schedule: (task: Promise<unknown>) => void;
};

export class AgentCore {
  protected readonly env: Env;
  protected readonly sql: () => SqlStorage;
  protected readonly broadcastFn: (payload: unknown) => void;
  protected readonly scheduleTask: (task: Promise<unknown>) => void;
  pendingActions: IAgentAction[] = [];
  imageActions: IAgentAction[] = [];
  docId: string | null = null;
  agentRole: string | null = null;
  agentContext: import("@earendil-works/chord/context").Context | null = null;
  boardSnapshot: IBoardSnapshot | null = null;
  boardRev = 0;
  boardWire = "";
  boardSelected: string[] = [];
  boardViewport: [number, number, number] = [0, 0, 1];
  attachments: IAgentAttachment[] = [];

  constructor(deps: IAgentCoreDeps) {
    this.env = deps.env;
    this.sql = deps.sql;
    this.broadcastFn = deps.broadcast;
    this.scheduleTask = deps.schedule;
  }

  propose(args: unknown) {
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

  addActivity(
    id: string,
    kind: string,
    label: string,
    status: AgentActivityStatus = "running",
  ) {
    this.sql().exec(
      "INSERT OR IGNORE INTO agent_activity (id, kind, label, status, created_at) VALUES (?, ?, ?, ?, ?)",
      id,
      kind,
      label.slice(0, 300),
      status,
      Date.now(),
    );
  }

  finishActivity(id: string, status: AgentActivityStatus, note?: string) {
    if (note) {
      this.sql().exec(
        "UPDATE agent_activity SET status = ?, label = label || ' · ' || ? WHERE id = ?",
        status,
        note.slice(0, 160),
        id,
      );
      return;
    }
    this.sql().exec(
      "UPDATE agent_activity SET status = ? WHERE id = ?",
      status,
      id,
    );
  }

  activity() {
    return activity(this.sql());
  }

  boardHost(): IBoardLoaderHost {
    return {
      env: this.env,
      sql: this.sql,
      docId: () => this.docId,
      boardSnapshot: () => this.boardSnapshot,
      setBoardSnapshot: value => {
        this.boardSnapshot = value;
      },
      boardRev: () => this.boardRev,
      setBoardRev: value => {
        this.boardRev = value;
      },
      boardWire: () => this.boardWire,
      setBoardWire: value => {
        this.boardWire = value;
      },
      boardSelected: () => this.boardSelected,
      setBoardSelected: value => {
        this.boardSelected = value;
      },
      boardViewport: () => this.boardViewport,
      setBoardViewport: value => {
        this.boardViewport = value;
      },
    };
  }

  addEvent(kind: string, data: unknown) {
    const created = Date.now();
    const payload = eventPayload(kind, data);
    const row = this.sql()
      .exec<{ seq: number }>(
        "INSERT INTO agent_events (kind, data, created_at) VALUES (?, ?, ?) RETURNING seq",
        kind,
        payload,
        created,
      )
      .toArray()[0];
    if (row) {
      this.broadcastFn({
        type: "event",
        event: { seq: row.seq, kind, data, createdAt: created },
      });
    }
  }

  events(after: number) {
    return readEvents(this.sql(), after);
  }

  recentEvents() {
    return readRecentEvents(this.sql());
  }

  pendingSubagentResults() {
    return pendingSubagentResults(this.sql());
  }

  markSubagentsDelivered(ids: string[]) {
    markSubagentsDelivered(this.sql(), ids);
  }

  markApplied(messageId: string) {
    markApplied(this.sql(), messageId);
  }

  historyPage(before?: number, limit = 30) {
    return historyPage(this.sql(), before, limit);
  }

  canEdit() {
    return this.agentRole === "owner" || this.agentRole === "editor";
  }

  save(message: AgentMessage) {
    saveMessage(this.sql(), message);
  }

  async startRun(runId: string, messageId: string) {
    await startRunRecord(
      this.sql(),
      this.env.RUN_CLOCK,
      this.docId,
      runId,
      messageId,
    );
  }

  hasRunningRuns() {
    return hasRunningRunRows(this.sql());
  }

  hasRunningSubagents() {
    return hasRunningSubagentRows(this.sql());
  }

  async finishRun(
    runId: string,
    status: FinalAgentRunStatus,
    reason?: string,
  ): Promise<boolean> {
    return finishRunRecord(
      this.sql(),
      this.env.RUN_CLOCK,
      this.docId,
      runId,
      status,
      reason,
      (id, next, note) => this.finishActivity(id, next, note),
    );
  }

  latestAssistantAfter(messageId: string) {
    return latestAssistantAfter(this.sql(), messageId);
  }

  allActions() {
    return [...this.pendingActions, ...this.imageActions];
  }

  saveTimeoutReply(userMessageId: string) {
    saveTimeoutReply(this.sql(), userMessageId, this.allActions());
  }

  setAttachments(attachments: IAgentAttachment[]) {
    this.attachments = attachments;
  }

  resetActions() {
    this.pendingActions = [];
    this.imageActions = [];
  }

  pushImageAction(action: IAgentAction) {
    this.imageActions.push(action);
  }
}
