CREATE TABLE boards (
  resource_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  project_id TEXT,
  thumbnail_key TEXT,
  thumbnail_rev INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX boards_workspace ON boards(workspace_id, updated_at);

CREATE TABLE board_comment_threads (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  object_id TEXT,
  offset_x REAL,
  offset_y REAL,
  resolved_at INTEGER,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX board_comment_threads_board ON board_comment_threads(board_id, created_at);

CREATE TABLE board_comment_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  board_id TEXT NOT NULL,
  author_user_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_picture TEXT,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX board_comment_messages_thread ON board_comment_messages(thread_id, created_at);
