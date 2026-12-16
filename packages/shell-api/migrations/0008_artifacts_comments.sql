CREATE TABLE artifacts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  project_id TEXT,
  thread_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'site',
  title TEXT NOT NULL,
  current_version_id TEXT,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX artifacts_workspace_updated ON artifacts(workspace_id, updated_at DESC);
CREATE INDEX artifacts_thread ON artifacts(thread_id, updated_at DESC);

CREATE TABLE artifact_versions (
  id TEXT PRIMARY KEY,
  artifact_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  entry_path TEXT NOT NULL DEFAULT 'index.html',
  file_count INTEGER NOT NULL DEFAULT 0,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  r2_prefix TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX artifact_versions_artifact ON artifact_versions(artifact_id, created_at DESC);

CREATE TABLE artifact_comments (
  id TEXT PRIMARY KEY,
  artifact_id TEXT NOT NULL,
  version_id TEXT,
  workspace_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  parent_id TEXT,
  author_user_id TEXT NOT NULL,
  body TEXT NOT NULL,
  anchor_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX artifact_comments_artifact ON artifact_comments(artifact_id, created_at ASC);
CREATE INDEX artifact_comments_thread ON artifact_comments(thread_id, status, created_at DESC);
