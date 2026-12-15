import type { IAgentAction } from "@uikit/protocol";
import type { AgentActivityStatus } from "./status";
import { messageFromRow, type AgentMessage, type AgentRow } from "./messages";

type SqlStorage = DurableObjectState["storage"]["sql"];

export type AgentActivity = {
  id: string;
  kind: string;
  label: string;
  status: AgentActivityStatus;
  createdAt: number;
};

export const activity = (sql: SqlStorage): AgentActivity[] =>
  sql
    .exec<{
      id: string;
      kind: string;
      label: string;
      status: AgentActivityStatus;
      created_at: number;
    }>(
      "SELECT id, kind, label, status, created_at FROM agent_activity ORDER BY created_at DESC LIMIT 30",
    )
    .toArray()
    .toReversed()
    .map(row => ({
      id: row.id,
      kind: row.kind,
      label: row.label,
      status: row.status,
      createdAt: row.created_at,
    }));

export const historyPage = (sql: SqlStorage, before?: number, limit = 30) => {
  const rows = sql
    .exec<AgentRow>(
      before
        ? "SELECT id, role, text, actions, suggestions, attachments, applied_at, created_at FROM agent_messages WHERE created_at < ? ORDER BY created_at DESC LIMIT ?"
        : "SELECT id, role, text, actions, suggestions, attachments, applied_at, created_at FROM agent_messages ORDER BY created_at DESC LIMIT ?",
      ...(before ? [before, limit] : [limit]),
    )
    .toArray()
    .toReversed();
  return {
    messages: rows.map(messageFromRow),
    nextCursor: rows.length === limit ? (rows[0]?.created_at ?? null) : null,
  };
};

export const latestAssistantAfter = (sql: SqlStorage, messageId: string) => {
  const row = sql
    .exec<AgentRow>(
      `SELECT id, role, text, actions, suggestions, attachments, applied_at, created_at
       FROM agent_messages
       WHERE role = 'assistant'
         AND created_at > (SELECT created_at FROM agent_messages WHERE id = ?)
       ORDER BY created_at DESC LIMIT 1`,
      messageId,
    )
    .toArray()[0];
  if (!row) return null;
  return messageFromRow(row);
};

export const saveMessage = (sql: SqlStorage, message: AgentMessage) => {
  sql.exec(
    "INSERT INTO agent_messages (id, role, text, actions, suggestions, attachments, applied_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    message.id,
    message.role,
    message.text,
    JSON.stringify(message.actions),
    JSON.stringify(message.suggestions ?? []),
    JSON.stringify(message.attachments ?? []),
    message.applied ? Date.now() : null,
    message.createdAt,
  );
};

export const markApplied = (sql: SqlStorage, messageId: string) => {
  sql.exec(
    "UPDATE agent_messages SET applied_at = ? WHERE id = ? AND applied_at IS NULL",
    Date.now(),
    messageId,
  );
};

export const saveTimeoutReply = (
  sql: SqlStorage,
  userMessageId: string,
  actions: IAgentAction[],
) => {
  const existing = sql
    .exec<{ id: string }>(
      "SELECT id FROM agent_messages WHERE role = 'assistant' AND created_at > (SELECT created_at FROM agent_messages WHERE id = ?) LIMIT 1",
      userMessageId,
    )
    .toArray()[0];
  if (existing) return;
  saveMessage(sql, {
    id: crypto.randomUUID(),
    role: "assistant",
    text: "The agent hit the 60-minute wall-clock limit and was stopped. The board may contain partial edits.",
    actions,
    applied: false,
    createdAt: Date.now(),
  });
};
