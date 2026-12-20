CREATE TABLE sandbox_shell_sessions (
  workspace_id TEXT NOT NULL,
  sandbox_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (workspace_id, sandbox_id)
);
