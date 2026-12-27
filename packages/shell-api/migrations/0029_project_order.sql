ALTER TABLE projects ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
CREATE INDEX projects_workspace_position ON projects (workspace_id, position);
