CREATE TABLE IF NOT EXISTS thread_plans (
  thread_id TEXT PRIMARY KEY,
  id TEXT NOT NULL,
  approval_id TEXT,
  status TEXT NOT NULL,
  plan_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS thread_plans_approval
  ON thread_plans(approval_id);
