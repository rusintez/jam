import type { Env } from "../env";
import {
  canFinalizeRun,
  type AgentRunStatus,
  type FinalAgentRunStatus,
} from "../agent-run-state";
import type { AgentActivityStatus } from "./status";

type SqlStorage = DurableObjectState["storage"]["sql"];

const RUN_LIMIT_MS = 60 * 60 * 1000;

export const startRunRecord = async (
  sql: SqlStorage,
  clock: Env["RUN_CLOCK"],
  docId: string | null,
  runId: string,
  messageId: string,
) => {
  const started = Date.now();
  const deadline = started + RUN_LIMIT_MS;
  sql.exec(
    "INSERT INTO agent_runs (id, message_id, started_at, deadline_at, status) VALUES (?, ?, ?, ?, 'running')",
    runId,
    messageId,
    started,
    deadline,
  );
  if (!docId) return;
  const stub = clock.get(clock.idFromName(docId));
  await stub.fetch("https://clock.internal/arm", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ docId, runId, deadline }),
  });
};

export const hasRunningRunRows = (sql: SqlStorage) =>
  Boolean(
    sql
      .exec<{ id: string }>(
        "SELECT id FROM agent_runs WHERE status = 'running' LIMIT 1",
      )
      .toArray()[0],
  );

export const hasRunningSubagentRows = (sql: SqlStorage) =>
  Boolean(
    sql
      .exec<{ id: string }>(
        "SELECT id FROM agent_subagents WHERE status = 'running' LIMIT 1",
      )
      .toArray()[0],
  );

export const finishRunRecord = async (
  sql: SqlStorage,
  clock: Env["RUN_CLOCK"],
  docId: string | null,
  runId: string,
  status: FinalAgentRunStatus,
  reason: string | undefined,
  finishActivity: (
    id: string,
    status: AgentActivityStatus,
    note?: string,
  ) => void,
) => {
  const current = sql
    .exec<{ status: string }>(
      "SELECT status FROM agent_runs WHERE id = ?",
      runId,
    )
    .toArray()[0];
  if (!current || !canFinalizeRun(current.status as AgentRunStatus)) {
    return false;
  }
  sql.exec(
    "UPDATE agent_runs SET status = ? WHERE id = ? AND status = 'running'",
    status,
    runId,
  );
  finishActivity(runId, status, reason);
  if (docId) {
    const stub = clock.get(clock.idFromName(docId));
    if (hasRunningSubagentRows(sql)) {
      await stub.fetch("https://clock.internal/arm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          docId,
          runId,
          deadline: Date.now() + RUN_LIMIT_MS,
        }),
      });
    } else {
      await stub.fetch("https://clock.internal/clear", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId }),
      });
    }
  }
  return true;
};

export const runningRunRows = (sql: SqlStorage) =>
  sql
    .exec<{ id: string }>("SELECT id FROM agent_runs WHERE status = 'running'")
    .toArray();

export const expiredRunRows = (sql: SqlStorage, now: number) =>
  sql
    .exec<{ id: string; message_id: string }>(
      "SELECT id, message_id FROM agent_runs WHERE status = 'running' AND deadline_at <= ?",
      now,
    )
    .toArray();
