CREATE TABLE sandbox_shell_tabs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  sandbox_id TEXT NOT NULL,
  session_id TEXT,
  title TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX sandbox_shell_tabs_lookup
  ON sandbox_shell_tabs(workspace_id, sandbox_id, created_at);

INSERT INTO sandbox_shell_tabs
  (id, workspace_id, sandbox_id, session_id, title, created_by, created_at, updated_at)
SELECT
  'st-' || lower(hex(randomblob(8))),
  s.workspace_id,
  s.sandbox_id,
  s.session_id,
  'Shell 1',
  COALESCE(r.owner_user_id, ''),
  s.updated_at,
  s.updated_at
FROM sandbox_shell_sessions s
LEFT JOIN resources r ON r.id = s.sandbox_id;

DROP TABLE sandbox_shell_sessions;
