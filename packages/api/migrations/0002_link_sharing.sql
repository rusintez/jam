ALTER TABLE docs
  ADD COLUMN share_role TEXT NOT NULL DEFAULT 'editor'
  CHECK (share_role IN ('editor', 'viewer', 'private'));
