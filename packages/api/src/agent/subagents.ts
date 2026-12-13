type SqlStorage = DurableObjectState["storage"]["sql"];

export const pendingSubagentResults = (sql: SqlStorage) => {
  const rows = sql
    .exec<{ id: string; title: string; result: string }>(
      "SELECT id, title, result FROM agent_subagents WHERE status = 'done' AND result != '' AND delivered_at IS NULL ORDER BY updated_at ASC LIMIT 5",
    )
    .toArray();
  if (!rows.length) return { ids: [] as string[], text: "" };
  const text = `\n\nBackground subagent results:\n${rows
    .map(row => `- ${row.title}: ${row.result}`)
    .join("\n")}`;
  return { ids: rows.map(row => row.id), text };
};

export const markSubagentsDelivered = (sql: SqlStorage, ids: string[]) => {
  for (const id of ids) {
    sql.exec(
      "UPDATE agent_subagents SET delivered_at = ? WHERE id = ?",
      Date.now(),
      id,
    );
  }
};
