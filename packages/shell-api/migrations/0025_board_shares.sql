CREATE TABLE board_shares (
  board_id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX board_shares_token ON board_shares(token);
