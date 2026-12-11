CREATE TABLE IF NOT EXISTS comment_threads (
  id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS comment_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_comment_threads_doc_updated
  ON comment_threads (doc_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_comment_messages_thread_created
  ON comment_messages (thread_id, created_at ASC);
