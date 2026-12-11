CREATE TABLE IF NOT EXISTS doc_versions (
  id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  label TEXT,
  r2_key TEXT NOT NULL,
  size INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_doc_versions_doc_created
  ON doc_versions (doc_id, created_at DESC);
