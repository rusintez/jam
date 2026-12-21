CREATE TABLE IF NOT EXISTS microsoft_connections (
  account_id TEXT PRIMARY KEY,
  connected_by_user_id TEXT NOT NULL,
  provider_account_id TEXT NOT NULL,
  microsoft_email TEXT NOT NULL,
  access_token_enc TEXT NOT NULL,
  refresh_token_enc TEXT NOT NULL,
  token_expires_at INTEGER NOT NULL,
  scopes_json TEXT NOT NULL DEFAULT '[]',
  needs_reconnect INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
