CREATE TABLE inbox_reads (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  read_through INTEGER NOT NULL,
  PRIMARY KEY (user_id, thread_id)
);

CREATE INDEX inbox_reads_thread ON inbox_reads(thread_id);
