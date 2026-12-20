CREATE TABLE IF NOT EXISTS google_connections (
  account_id TEXT PRIMARY KEY,
  connected_by_user_id TEXT NOT NULL,
  provider_account_id TEXT NOT NULL,
  google_email TEXT NOT NULL,
  access_token_enc TEXT NOT NULL,
  refresh_token_enc TEXT NOT NULL,
  token_expires_at INTEGER NOT NULL,
  scopes_json TEXT NOT NULL DEFAULT '[]',
  needs_reconnect INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS google_app_calendars (
  account_id TEXT NOT NULL,
  calendar_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  time_zone TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, calendar_id)
);
