CREATE TABLE IF NOT EXISTS comment_reads (
  user_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  read_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, thread_id)
);

CREATE INDEX IF NOT EXISTS idx_comment_reads_thread
  ON comment_reads (thread_id);
