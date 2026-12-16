CREATE TABLE thread_files (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'upload',
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX thread_files_thread ON thread_files(thread_id, created_at);
