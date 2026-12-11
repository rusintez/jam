CREATE TABLE IF NOT EXISTS doc_visits (
  user_id TEXT NOT NULL,
  doc_id TEXT NOT NULL,
  opened_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, doc_id)
);

CREATE INDEX IF NOT EXISTS idx_doc_visits_user_opened
  ON doc_visits (user_id, opened_at DESC);
