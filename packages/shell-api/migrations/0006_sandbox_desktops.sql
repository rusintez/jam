CREATE TABLE sandbox_desktops (
  sandbox_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kasm_user TEXT NOT NULL,
  kasm_password TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'missing' CHECK (status IN ('missing', 'provisioning', 'ready', 'error')),
  error TEXT,
  updated_at INTEGER NOT NULL
);
CREATE INDEX sandbox_desktops_workspace ON sandbox_desktops(workspace_id);
