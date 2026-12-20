CREATE TABLE board_comment_reads (
  board_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  read_at INTEGER NOT NULL,
  PRIMARY KEY (board_id, thread_id, user_id)
);
CREATE INDEX board_comment_reads_user ON board_comment_reads(board_id, user_id);
