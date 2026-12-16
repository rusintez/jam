-- Local/demo seed for shell-api. Safe to re-run while developing.
INSERT OR REPLACE INTO users (id, email, name, picture, created_at) VALUES
  ('u-avery', 'avery@acme.test', 'Avery Quinn', NULL, 1766000000000),
  ('u-jordan', 'jordan@acme.test', 'Jordan Lee', NULL, 1766000000000),
  ('u-maya', 'maya@northwind.test', 'Maya Chen', NULL, 1766000000000);

INSERT OR REPLACE INTO accounts (id, principal_user_id, name, plan, seat_limit, created_at) VALUES
  ('acc-acme', 'u-avery', 'Acme Inc', 'team', 5, 1766000000000),
  ('acc-northwind', 'u-maya', 'Northwind Studio', 'team', 3, 1766000000000);

INSERT OR REPLACE INTO account_members (account_id, user_id, role, created_at) VALUES
  ('acc-acme', 'u-avery', 'principal', 1766000000000),
  ('acc-acme', 'u-jordan', 'member', 1766000000000),
  ('acc-northwind', 'u-maya', 'principal', 1766000000000),
  ('acc-northwind', 'u-avery', 'member', 1766000000000);

INSERT OR REPLACE INTO workspaces (id, account_id, name, slug, created_at) VALUES
  ('ws-acme', 'acc-acme', 'Acme Inc', 'acme', 1766000000000),
  ('ws-northwind', 'acc-northwind', 'Northwind Studio', 'northwind', 1766000060000);

INSERT OR REPLACE INTO projects (id, workspace_id, name, created_at) VALUES
  ('prj-launch', 'ws-acme', 'Launch', 1766000001000),
  ('prj-research', 'ws-acme', 'Research', 1766000002000),
  ('prj-rebrand', 'ws-northwind', 'Rebrand', 1766000061000);

INSERT OR REPLACE INTO threads (
  id, workspace_id, project_id, kind, title, read_only, created_by,
  last_message_at, last_summary, last_author_name, created_at
) VALUES
  (
    't-launch', 'ws-acme', 'prj-launch', 'thread', 'Launch plan', 0, 'u-avery',
    1766000100000,
    'I drafted a 3-step launch checklist with owners for positioning, demo flow, and announcement.',
    'Astra', 1766000005000
  ),
  (
    't-whatsapp', 'ws-acme', NULL, 'thread', 'WhatsApp: design sync', 1, 'u-system',
    1766000200000,
    'Imported conversation · 14 messages from the design sync group.',
    'Imported · Sofia', 1766000006000
  ),
  (
    't-owner-notes', 'ws-acme', 'prj-research', 'thread', 'Owner notes', 0, 'u-avery',
    1766000150000,
    'Private notes for the principal. Only you can see this thread.',
    'Astra', 1766000007000
  ),
  (
    't-cos-acme', 'ws-acme', NULL, 'cos', 'Chief of Staff', 0, 'u-avery',
    1766000300000,
    'I reviewed your active threads and flagged the launch checklist as the top priority.',
    'Astra', 1766000008000
  ),
  (
    't-northwind', 'ws-northwind', 'prj-rebrand', 'thread', 'Northwind rebrand review', 0, 'u-maya',
    1766000400000,
    'Can you review the rebrand direction before Friday? The type scale and color notes are in the brief.',
    'Maya Chen', 1766000065000
  ),
  (
    't-northwind-brief', 'ws-northwind', 'prj-rebrand', 'thread', 'Northwind shared brief', 1, 'u-system',
    1766000500000,
    'Imported design brief · 14 pages.',
    'Maya Chen', 1766000066000
  );

INSERT OR REPLACE INTO thread_members (thread_id, user_id, role, created_at) VALUES
  ('t-launch', 'u-avery', 'member', 1766000005000),
  ('t-launch', 'u-jordan', 'member', 1766000005001),
  ('t-whatsapp', 'u-avery', 'member', 1766000006000),
  ('t-whatsapp', 'u-jordan', 'member', 1766000006001),
  ('t-owner-notes', 'u-avery', 'member', 1766000007000),
  ('t-cos-acme', 'u-avery', 'member', 1766000008000),
  ('t-northwind', 'u-maya', 'member', 1766000065000),
  ('t-northwind', 'u-avery', 'member', 1766000065001),
  ('t-northwind-brief', 'u-maya', 'member', 1766000066000),
  ('t-northwind-brief', 'u-avery', 'member', 1766000066001);

INSERT OR REPLACE INTO resources (id, workspace_id, kind, name, config_json, owner_user_id, created_at) VALUES
  ('res-jam', 'ws-acme', 'jam_board', 'Launch jam board', '{}', 'u-avery', 1766000010000),
  ('res-gmail', 'ws-acme', 'connector', 'Gmail · founder@acme.test', '{}', 'u-avery', 1766000011000),
  ('res-computer', 'ws-acme', 'computer', 'LinkedIn workstation', '{}', 'u-avery', 1766000012000),
  ('res-northwind-brief', 'ws-northwind', 'file', 'Rebrand brief.pdf', '{}', 'u-maya', 1766000067000);

INSERT OR REPLACE INTO thread_resource_links (thread_id, resource_id, access_json, added_by, created_at) VALUES
  ('t-launch', 'res-jam', '{"inspect":true,"use":true,"write":true}', 'u-avery', 1766000100000),
  ('t-launch', 'res-gmail', '{"inspect":true,"use":true,"write":false}', 'u-avery', 1766000100001),
  ('t-launch', 'res-computer', '{"inspect":true,"use":true,"write":false}', 'u-avery', 1766000100002),
  ('t-northwind', 'res-northwind-brief', '{"inspect":true,"use":true,"write":false}', 'u-maya', 1766000400000);

-- Workspace sandboxes: every workspace gets a default sandbox at setup.
DELETE FROM thread_resource_links WHERE resource_id = 'res-computer';
DELETE FROM resources WHERE id = 'res-computer';
DELETE FROM computers WHERE id = 'res-computer';

INSERT OR REPLACE INTO resources (id, workspace_id, kind, name, config_json, owner_user_id, created_at) VALUES
  ('sb-acme-default', 'ws-acme', 'sandbox', 'Workspace sandbox', '{"default":true}', 'u-avery', 1766000013000),
  ('sb-acme-research', 'ws-acme', 'sandbox', 'Research sandbox', '{"default":false}', 'u-avery', 1766000014000),
  ('sb-northwind-default', 'ws-northwind', 'sandbox', 'Workspace sandbox', '{"default":true}', 'u-maya', 1766000068000);

INSERT OR REPLACE INTO computers (id, workspace_id, name, sprite_name, status, created_by, created_at) VALUES
  ('sb-acme-default', 'ws-acme', 'Workspace sandbox', 'shell-ws-acme-sb-acme-default', 'cold', 'u-avery', 1766000013000),
  ('sb-acme-research', 'ws-acme', 'Research sandbox', 'shell-ws-acme-sb-acme-research', 'cold', 'u-avery', 1766000014000),
  ('sb-northwind-default', 'ws-northwind', 'Workspace sandbox', 'shell-ws-northwind-sb-northwind-default', 'cold', 'u-maya', 1766000068000);

INSERT OR REPLACE INTO thread_resource_links (thread_id, resource_id, access_json, added_by, created_at) VALUES
  ('t-launch', 'sb-acme-default', '{"inspect":true,"use":true,"write":true}', 'u-avery', 1766000110000),
  ('t-whatsapp', 'sb-acme-default', '{"inspect":true,"use":true,"write":true}', 'u-avery', 1766000110001),
  ('t-owner-notes', 'sb-acme-default', '{"inspect":true,"use":true,"write":true}', 'u-avery', 1766000110002),
  ('t-cos-acme', 'sb-acme-default', '{"inspect":true,"use":true,"write":true}', 'u-avery', 1766000110003),
  ('t-northwind', 'sb-northwind-default', '{"inspect":true,"use":true,"write":true}', 'u-maya', 1766000410000),
  ('t-northwind-brief', 'sb-northwind-default', '{"inspect":true,"use":true,"write":true}', 'u-maya', 1766000410001);
