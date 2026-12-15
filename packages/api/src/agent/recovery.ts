import type { EntryRecord } from "@earendil-works/pi-durable";
import {
  lastAssistantText,
  recoverFromEntries,
  type AgentMessage,
} from "./messages";
import type { AgentActivityStatus } from "./status";

type SqlStorage = DurableObjectState["storage"]["sql"];

export type IRecoveryHost = {
  sql: () => SqlStorage;
  addEvent: (kind: string, data: unknown) => void;
  finishActivity: (
    id: string,
    status: AgentActivityStatus,
    note?: string,
  ) => void;
  save: (message: AgentMessage) => void;
  sessionBusy: (sessionId?: string) => Promise<boolean>;
  sessionMessages: (sessionId?: string) => Promise<readonly EntryRecord[]>;
};

export const syncRunningSubagents = async (host: IRecoveryHost) => {
  const rows = host
    .sql()
    .exec<{ id: string; session_id: string }>(
      "SELECT id, session_id FROM agent_subagents WHERE status = 'running' AND session_id IS NOT NULL AND created_at <= ? LIMIT 10",
      Date.now() - 20_000,
    )
    .toArray();
  for (const row of rows) {
    if (await host.sessionBusy(row.session_id).catch(() => true)) continue;
    const text = lastAssistantText(await host.sessionMessages(row.session_id));
    if (!text) continue;
    host
      .sql()
      .exec(
        "UPDATE agent_subagents SET status = 'done', result = ?, updated_at = ? WHERE id = ? AND status = 'running'",
        text.slice(0, 20_000),
        Date.now(),
        row.id,
      );
    host.addEvent("subagent", {
      id: row.id,
      status: "done",
      result: text.slice(0, 2_000),
    });
  }
};

export const recoverRunningRuns = async (host: IRecoveryHost) => {
  const run = host
    .sql()
    .exec<{ id: string; message_id: string }>(
      "SELECT id, message_id FROM agent_runs WHERE status = 'running' AND started_at <= ? ORDER BY started_at DESC LIMIT 1",
      Date.now() - 20_000,
    )
    .toArray()[0];
  if (!run) return;
  if (await host.sessionBusy()) return;
  const recovered = recoverFromEntries(await host.sessionMessages());
  if (!recovered) return;
  const hasReply = host
    .sql()
    .exec<{ id: string }>(
      "SELECT id FROM agent_messages WHERE role = 'assistant' AND created_at > (SELECT created_at FROM agent_messages WHERE id = ?) LIMIT 1",
      run.message_id,
    )
    .toArray()[0];
  if (hasReply) return;
  host.save({
    id: crypto.randomUUID(),
    role: "assistant",
    text: recovered.text,
    actions: recovered.actions,
    applied: false,
    createdAt: Date.now(),
  });
  host
    .sql()
    .exec("UPDATE agent_runs SET status = 'recovered' WHERE id = ?", run.id);
  host.finishActivity(run.id, "done", "Recovered after restart");
  host.addEvent("run", { status: "recovered", runId: run.id });
};
