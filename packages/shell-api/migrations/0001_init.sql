CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  picture TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  principal_user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  seat_limit INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE account_members (
  account_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('principal', 'member')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, user_id)
);
CREATE UNIQUE INDEX account_single_principal
  ON account_members(account_id) WHERE role = 'principal';
CREATE INDEX account_members_user ON account_members(user_id);

CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX workspaces_account ON workspaces(account_id);

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX projects_workspace ON projects(workspace_id);

CREATE TABLE threads (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  project_id TEXT,
  kind TEXT NOT NULL DEFAULT 'thread' CHECK (kind IN ('thread', 'cos')),
  title TEXT NOT NULL,
  read_only INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  last_message_at INTEGER,
  last_summary TEXT,
  last_author_name TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX threads_workspace_activity
  ON threads(workspace_id, last_message_at DESC);
CREATE INDEX threads_project ON threads(project_id);

CREATE TABLE thread_members (
  thread_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (thread_id, user_id)
);
CREATE INDEX thread_members_user ON thread_members(user_id);

CREATE TABLE invites (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  accepted_at INTEGER
);
CREATE INDEX invites_thread ON invites(thread_id);
CREATE INDEX invites_email ON invites(email);

CREATE TABLE resources (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  config_json TEXT NOT NULL DEFAULT '{}',
  owner_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX resources_workspace ON resources(workspace_id);

CREATE TABLE thread_resource_links (
  thread_id TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  access_json TEXT NOT NULL DEFAULT '{}',
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (thread_id, resource_id)
);

CREATE TABLE computers (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sprite_name TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'stopped',
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX computers_workspace ON computers(workspace_id);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  workspace_id TEXT,
  thread_id TEXT,
  actor_user_id TEXT,
  kind TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX audit_events_workspace ON audit_events(workspace_id, created_at);
CREATE INDEX audit_events_thread ON audit_events(thread_id, created_at);
