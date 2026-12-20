ALTER TABLE projects ADD COLUMN archived_at INTEGER;
ALTER TABLE threads ADD COLUMN archived_at INTEGER;
ALTER TABLE resources ADD COLUMN archived_at INTEGER;
ALTER TABLE artifacts ADD COLUMN archived_at INTEGER;
ALTER TABLE sites ADD COLUMN archived_at INTEGER;
ALTER TABLE project_style_guides ADD COLUMN archived_at INTEGER;
ALTER TABLE workspace_style_guides ADD COLUMN archived_at INTEGER;
