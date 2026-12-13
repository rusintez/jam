import { compactEventData } from "../events";
import { parseJson } from "../json";
import { withLatestRun } from "../event-history";

type SqlStorage = DurableObjectState["storage"]["sql"];

export const readEvents = (sql: SqlStorage, after: number) =>
  sql
    .exec<{ seq: number; kind: string; data: string; created_at: number }>(
      `SELECT seq, kind, data, created_at FROM (
        SELECT seq, kind, data, created_at
        FROM agent_events WHERE seq > ?
        ORDER BY seq DESC LIMIT 80
      ) ORDER BY seq ASC`,
      after,
    )
    .toArray()
    .map(row => ({
      seq: row.seq,
      kind: row.kind,
      data: compactEventData(row.kind, parseJson(row.data, {})),
      createdAt: row.created_at,
    }));

export const readRecentEvents = (sql: SqlStorage) => {
  const rows = sql
    .exec<{ seq: number; kind: string; data: string; created_at: number }>(
      "SELECT seq, kind, data, created_at FROM agent_events ORDER BY seq DESC LIMIT 120",
    )
    .toArray()
    .toReversed();
  const latestRun = sql
    .exec<{ seq: number; kind: string; data: string; created_at: number }>(
      "SELECT seq, kind, data, created_at FROM agent_events WHERE kind = 'run' ORDER BY seq DESC LIMIT 1",
    )
    .toArray()[0];
  return withLatestRun(rows, latestRun).map(row => ({
    seq: row.seq,
    kind: row.kind,
    data: compactEventData(row.kind, parseJson(row.data, {}), "live"),
    createdAt: row.created_at,
  }));
};
