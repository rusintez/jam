import type { IToolResult } from "./result";

type SqlStorage = DurableObjectState["storage"]["sql"];

export const remember = (sql: SqlStorage, args: unknown): IToolResult => {
  const input = args as { text?: string; tags?: string };
  const text = input.text?.trim();
  if (!text) {
    return {
      output: [{ type: "text", text: "Memory text is required." }],
    };
  }
  const id = crypto.randomUUID();
  sql.exec(
    "INSERT INTO agent_memory (id, text, tags, created_at) VALUES (?, ?, ?, ?)",
    id,
    text,
    input.tags?.trim() ?? "",
    Date.now(),
  );
  return {
    output: [{ type: "text", text: `Remembered as ${id}.` }],
  };
};

export const recall = (sql: SqlStorage, args: unknown): IToolResult => {
  const query = String((args as { query?: unknown }).query ?? "").trim();
  if (!query) {
    return {
      output: [{ type: "text", text: "Query is required." }],
    };
  }
  const rows = sql
    .exec<{ id: string; text: string; tags: string; created_at: number }>(
      "SELECT id, text, tags, created_at FROM agent_memory WHERE text LIKE ? OR tags LIKE ? ORDER BY created_at DESC LIMIT 20",
      `%${query}%`,
      `%${query}%`,
    )
    .toArray();
  return {
    output: [{ type: "text", text: JSON.stringify({ memories: rows }) }],
  };
};
