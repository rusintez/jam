ALTER TABLE workspaces ADD COLUMN default_model_id TEXT;
ALTER TABLE workspaces ADD COLUMN default_thinking_level TEXT;
ALTER TABLE threads ADD COLUMN model_id TEXT;
ALTER TABLE threads ADD COLUMN thinking_level TEXT;
