CREATE TABLE sites (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  project_id TEXT,
  thread_id TEXT,
  sandbox_id TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  port INTEGER NOT NULL,
  title TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX sites_workspace ON sites(workspace_id);
CREATE INDEX sites_thread ON sites(thread_id);

CREATE TABLE sandbox_portals (
  sandbox_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  secret TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
