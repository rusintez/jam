# Shell backend architecture (`packages/shell-api`)

Read [README.md](README.md) and [architecture.md](architecture.md) first.
This package is isolated from `packages/api` from day one. Reuse patterns and
versions from existing code where useful, but copy/adapt into `shell-api`; do
not import Jam API modules or share Jam D1/R2/DO bindings.

## 1. Stack

| Layer          | Choice                                                                          |
| -------------- | ------------------------------------------------------------------------------- |
| Runtime        | Cloudflare Workers + Durable Objects (SQLite-backed)                            |
| HTTP           | Hono + Zod contracts                                                            |
| Auth           | Isolated shell sessions/users (cookies; Google OAuth now; dev login local-only) |
| D1             | `uikit-shell` relational control plane                                          |
| R2             | `uikit-shell-assets` workspace-prefixed assets                                  |
| Agent runtime  | `agents` + `@earendil-works/pi-durable` + `@earendil-works/pi-ai`               |
| Model provider | `deepseek` via pi-ai (same provider family as existing API); pluggable later    |
| Web tools      | `agents/websearch/pi`, `agents/webfetch/pi` + `env.AI`                          |
| Sandboxes      | Fly Sprites server-side API (`SPRITE_TOKEN`), later                             |
| Tooling        | Wrangler, TypeScript strict, Vitest                                             |

Exact dependency families mirror existing API: `agents@0.35.1`,
`@earendil-works/pi-durable@1.8.0`, `@earendil-works/pi-ai@1.8.0`,
`@earendil-works/pi-schema@1.8.0`, `@earendil-works/chord@1.8.0`, `hono`,
`zod`; dev: `wrangler`, `@cloudflare/workers-types`, `vitest`.

**Not core dependencies in v1:** `ai`, `@ai-sdk/react`, `@cloudflare/ai-chat`,
`chat` (Vercel Chat SDK). Shell uses its own typed event protocol and
pi-durable harness. Later connectors/WhatsApp bridges may use Chat SDK
adapters behind isolated resource modules.

## 2. Topology

```text
Browser (shell-ui)
  │ HTTPS /api/shell/*                  WebSocket /api/shell/...
  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ shell-api Worker (Hono)                                                  │
│  session auth → tenancy/authz → route/DO dispatch                        │
│  strip untrusted identity headers; pass verified internal context        │
└──────┬──────────────────────┬───────────────────────┬───────────────────┘
       │                      │                       │
       ▼                      ▼                       ▼
┌──────────────┐      ┌───────────────┐      ┌─────────────────────────────┐
│ D1           │      │ R2            │      │ Durable Objects             │
│ uikit-shell  │      │ uikit-shell-  │      │                             │
│              │      │ assets        │      │ WORKSPACE → WorkspaceDO     │
│ users        │      │               │      │   presence + invalidation   │
│ sessions     │      │ workspaces/   │      │                             │
│ accounts     │      │   {wsId}/...  │      │ THREAD    → ThreadAgent     │
│ account_     │      └───────────────┘      │   event log + pi-durable    │
│  members     │                             │   messages/runs/WS          │
│ workspaces   │                             │                             │
│ projects     │                             │ COS       → CoSAgent        │
│ threads      │                             │   principal-only, same      │
│ thread_      │                             │   runtime + tools           │
│  members     │                             │                             │
│ invites      │                             │ COMPUTER  → ComputerDO      │
│ resources    │                             │   Fly Sprites/VNC/secrets   │
│ thread_      │                             │   (later)                   │
│  resource_   │                             └─────────────────────────────┘
│  links       │
│ computers    │
│ audit_events │
└──────────────┘

D1 = relation/control-plane + list/inbox summaries
ThreadAgent DO SQLite = authoritative room event log + pi-durable state
WorkspaceDO = live hub; no LLM; does not own durable message content
```

## 3. Bindings (`wrangler.jsonc`)

Planned isolated Worker name: `uikit-shell-api`, own custom domain/route later.
No shared DB/R2/DO bindings with Jam.

```jsonc
{
  "name": "uikit-shell-api",
  "main": "src/index.ts",
  "compatibility_date": "2025-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "vars": {
    "ENVIRONMENT": "production",
    "SHELL_APP_ORIGIN": "https://shell.example",
    "AUTH_ORIGIN": "https://shell.example",
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "uikit-shell",
      "migrations_dir": "migrations",
    },
  ],
  "r2_buckets": [{ "binding": "BUCKET", "bucket_name": "uikit-shell-assets" }],
  "durable_objects": {
    "bindings": [
      { "name": "WORKSPACE", "class_name": "WorkspaceDO" },
      { "name": "THREAD", "class_name": "ThreadAgent" },
      { "name": "COS", "class_name": "CoSAgent" },
      { "name": "COMPUTER", "class_name": "ComputerDO" },
    ],
  },
  "migrations": [
    {
      "tag": "v1",
      "new_sqlite_classes": [
        "WorkspaceDO",
        "ThreadAgent",
        "CoSAgent",
        "ComputerDO",
      ],
    },
  ],
  "ai": { "binding": "AI" },
}
```

Secrets: `SESSION_SECRET`, `DEEPSEEK_API_KEY`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `SPRITE_TOKEN` (when computers ship). Dev config uses
`ENVIRONMENT=development` + dev user or explicit dev login; never enable dev
auth in production.

## 4. Tenancy, auth, and authorization

### 4.1 Roles

- `account_members.role`: `principal` | `member`. Exactly one `principal` per
  account; enforce with unique partial index. Extend via migration later.
- `thread_members.role`: default `member`; include a `role` column now so
  editor/viewer/owner can be added later without reshaping tables.
- Principal access is derived from `accounts.principal_user_id` (and principal
  membership row). Members are account members; seats are unlimited for now,
  and members **do not** get workspace-wide access.
- A member's workspace/thread visibility:
  - threads via `thread_members(thread_id, user_id)`
  - resources only via `thread_resource_links` of threads they can access
  - workspace switcher list = distinct workspaces of their accessible threads
- No CoS/Library routes or data for members. Enforce 403 at Worker.

### 4.2 Auth

- Isolated shell `users` + `sessions` tables and cookie (HttpOnly, Secure,
  SameSite=Lax, signed/HMAC or random session id hashed in DB). Origin/CSRF
  checks on mutating routes.
- Initial production login can follow Jam's Google OAuth + optional passkeys
  patterns, but in shell's own tables/routes. Dev mode: development-only user
  seeding (`SHELL_DEV_USER_EMAIL`).
- Invites are tokenized (random secret, store only hash + expiry); accepting
  verifies session email / requires sign-in.

### 4.3 Authz middleware

Worker middleware resolves:

```text
requireUser(session) -> { userId, email, ... }
requirePrincipal(accountId) -> account.principal_user_id === user.id
requireThreadAccess(threadId) -> principal OR thread_members row
requireThreadWrite(threadId) -> not readOnly + principal/editor permission
requireWorkspacePrincipal(workspaceId) -> account principal only
```

All browser-facing routes validate session and tenancy. Before forwarding to a
DO, the Worker strips any client-supplied identity/role headers and adds
verified internal context (`x-shell-user-id`, `x-shell-account-id`,
`x-shell-workspace-id`, `x-shell-role`, `x-shell-principal`) plus optional HMAC
signature. DOs trust only Worker-forwarded requests and re-check invariants
(e.g. read-only rejection).

## 5. D1 schema

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  picture TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,          -- hashed session token or random id
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  principal_user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  seat_limit INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE account_members (
  account_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('principal', 'member')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, user_id)
);
CREATE UNIQUE INDEX account_single_principal
  ON account_members(account_id) WHERE role = 'principal';

CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE threads (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  project_id TEXT,
  kind TEXT NOT NULL DEFAULT 'thread' CHECK (kind IN ('thread', 'cos')),
  title TEXT NOT NULL,
  read_only INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  last_message_at INTEGER,
  last_summary TEXT,
  last_author_name TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX threads_workspace_activity ON threads(workspace_id, last_message_at DESC);

CREATE TABLE thread_members (
  thread_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (thread_id, user_id)
);

CREATE TABLE invites (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  accepted_at INTEGER
);

-- Library/resource contracts are deferred, but keep the tables ready.
CREATE TABLE resources (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  config_json TEXT NOT NULL DEFAULT '{}',
  owner_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE thread_resource_links (
  thread_id TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  access_json TEXT NOT NULL DEFAULT '{}',
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (thread_id, resource_id)
);

CREATE TABLE computers (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sprite_name TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'stopped',
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  workspace_id TEXT,
  thread_id TEXT,
  actor_user_id TEXT,
  kind TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
```

D1 is the relational/control plane and list index; ThreadAgent DO SQLite is
authoritative for room messages/events/runs. Thread summary columns in D1
(`last_message_at`, `last_summary`, `last_author_name`) drive Inbox/thread-list
ordering and are updated by ThreadAgent after message/run completion; live
clients get an invalidation and refetch on reconnect.

## 6. Durable Objects

### 6.1 `WorkspaceDO` (binding `WORKSPACE`)

- ID: `env.WORKSPACE.idFromName("workspace:" + workspaceId)`.
- Lightweight live hub; no pi-durable/LLM.
- WebSocket presence/connections + live invalidation fanout:
  thread created/updated, inbox updated, project changed, member presence.
- Principal/member auth happens in Worker before forwarding; member sockets only
  receive events for threads they can access (or workspace events are
  refetch-oriented and filtered by API authz).
- Uses `agents/websockets` or DO WebSocket hibernation; ephemeral presence is
  in memory/attachments, not D1 source of truth.

### 6.2 `ThreadAgent` (binding `THREAD`)

- ID: `env.THREAD.idFromName("thread:" + threadId)`.
- Extends `DurableObject<Env>` with SQLite storage; isolated adaptation of
  existing `packages/api/src/agent.ts` pattern:
  - `createModels` + deepseek provider + API key credentials
  - `createRegistry` with shell tool/hook extensions
  - `webSockets = new WebSockets(...)` (thread event replay + broadcasts)
  - `harness = new PiHarness({ harness: Harness.open(storage, instrument(...)), defaults: ... })`
  - `Lifecycle.install(this).use(webSockets).use(harness)`
  - `initThreadTables(ctx.storage.sql)` (shell tables; pi-durable manages its
    own SQLite tables in the same DO storage)
- Own SQLite tables:

```sql
CREATE TABLE thread_events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE thread_messages (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL,
  author_kind TEXT NOT NULL,      -- 'user' | 'agent' | 'system' | 'imported'
  author_id TEXT,
  author_name TEXT,
  parts_json TEXT NOT NULL,
  run_id TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE thread_runs (
  id TEXT PRIMARY KEY,
  request_id TEXT UNIQUE,
  status TEXT NOT NULL,           -- queued/running/completed/error/aborted
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  error TEXT
);

CREATE TABLE thread_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

- **Submit flow**:
  1. Worker validates session/thread access and read-only; forwards POST/WS
     message to DO with verified headers and `clientMutationId`.
  2. DO dedupes `clientMutationId`/message id, appends `message.created` event
     - message row, broadcasts to all thread sockets.
  3. DO calls pi-durable submit with `requestId = clientMutationId` (durable
     idempotency).
  4. Registry hooks on `GenerationTask`/`ToolTask`/`CompactionTask` append and
     broadcast `run.started`, `run.thought`, `run.progress`, `run.tool`,
     `run.approval_requested`, `run.artifact`, `run.completed`/`run.error`.
  5. Final assistant entry/message committed with `runId`; update D1 summary and
     notify WorkspaceDO; all participants receive events.
- **Crash/resume**: pi-durable stores submissions/tasks/checkpoints in DO
  SQLite; DO arms alarm via `onWake`/`wake` pattern; resumed runs emit
  continuation events, reconciled against `requestId`/`runId` so message/event
  log stays consistent. One active AI run per thread initially; queued
  submissions run in order.
- **Approvals/signals**: pi-durable sleeps/signals; thread approval event has
  `approvalId`; POST/WS approval validates participant permission then signals
  the durable task; audit event recorded.
- **Read-only**: DO rejects participant message writes and pi-durable submits;
  only internal import service can append imported messages/events.
- **Replay**: WebSocket connect with `after=seq` sends events from
  `thread_events` after seq plus current snapshot metadata; event payloads are
  Zod-typed in `contracts/`.

### 6.3 `CoSAgent` (binding `COS`)

- ID: `env.COS.idFromName("cos:" + workspaceId + ":" + principalUserId)` — one
  principal-only CoS per workspace initially.
- Shares thread runtime modules (SQLite event log, sockets, pi-durable harness)
  with `ThreadAgent` but lives in its own DO namespace/class for isolation.
- Endpoints/WS reject non-principal sessions with 403. Only principal can read
  or post; no member visibility.
- Principal-scoped orchestration tools (implemented as shell-api internal
  service/tool modules, not direct browser calls):
  - read/search principal Inbox and thread summaries
  - create/move/rename projects and threads
  - summarize threads / start follow-up work
  - inspect Library/resource catalog and link resources (stub now, later)
  - manage workspace settings (principal only)
- Destructive/orchestration changes emit approval cards in CoS thread and
  `audit_events`; tool execution uses principal identity, never broader
  service-role bypass.
- CoS thread is `kind='cos'` in D1 but hidden from normal thread lists and
  inaccessible to members.

### 6.4 `ComputerDO` (binding `COMPUTER`, later)

- ID: `env.COMPUTER.idFromName("computer:" + computerId)`.
- Owns Fly Sprite lifecycle: create/resume/destroy/idle timeout; name
  `shell-{workspaceId}-{computerId}` sanitized; `SPRITE_TOKEN` secret.
- Injects vault secrets server-side at launch; never sends secret values to
  model prompts, thread messages, browser, or logs.
- VNC/web-terminal access via short-lived signed tickets and Worker/DO proxy
  after verifying thread link capability + user access; audit sessions/commands.
- Thread tool calls validate a `thread_resource_links` row for that computer +
  permission before RPC to `ComputerDO`.
- Existing [`packages/api/src/sprites.ts`](../../packages/api/src/sprites.ts)
  is a reference for Fly Sprites HTTP API calls (`/v1/sprites`, exec streaming);
  copy/adapt in `shell-api/computers`, do not import Jam modules.

## 7. HTTP + WebSocket surface

### 7.1 HTTP

```text
GET  /api/shell/me
  -> { user, isPrincipal, account, workspaces[], sharedWorkspaces[], capabilities }

GET  /api/shell/workspaces/:workspaceId/home
  -> { workspace, projects[], threads[], inbox[] }   (principal or shared member scope)

GET  /api/shell/workspaces/:workspaceId/inbox
  -> recent reply rows sorted by recency (derived from threads summary columns)

GET  /api/shell/workspaces/:workspaceId/threads
GET  /api/shell/workspaces/:workspaceId/projects
POST /api/shell/accounts/:accountId/workspaces            principal only
POST /api/shell/threads                                   principal only
PATCH /api/shell/threads/:threadId                        principal only
DELETE /api/shell/threads/:threadId                       principal only
POST /api/shell/threads/:threadId/members                principal only
DELETE /api/shell/threads/:threadId/members/:userId       principal only
POST /api/shell/threads/:threadId/members/invite          principal only
POST /api/shell/threads/:threadId/resources               principal only
GET  /api/shell/threads/:threadId/snapshot?after=seq
GET  /api/shell/threads/:threadId/suggestions             contextual follow-ups (cached)
POST /api/shell/threads/:threadId/messages                shared non-read-only
POST /api/shell/threads/:threadId/runs/:runId/cancel
POST /api/shell/threads/:threadId/approvals/:approvalId   { decision }
GET/POST /api/shell/workspaces/:workspaceId/cos/*         principal only
```

Members only receive shared-thread/snapshot/send/cancel/approval routes and
Inbox/home scoped to their shared threads. Any principal endpoint returns 403
for members. Read-only threads reject POST messages/runs/approvals.

### 7.2 WebSocket protocol

Paths:

- `/api/shell/workspaces/:workspaceId/ws` — workspace presence + sidebar/inbox
  invalidations for principal/member (filtered to accessible threads).
- `/api/shell/threads/:threadId/ws?after=seq` — thread snapshot + ordered live
  events; Worker validates access + read-only context, then forwards upgrade to
  `ThreadAgent` with verified headers.
- CoS socket path/headers principal-only.

Client frames (Zod): `subscribe { after }`, `send_message { clientMutationId,
parts }`, `cancel_run { runId }`, `resolve_approval { approvalId, decision }`,
`presence { state? }`.

Server frames/events:

```text
snapshot { thread, seq, messages[], runs[], resourceLinks[], presence[] }
message.created / message.updated { message, seq }
run.started / run.thought / run.progress / run.tool /
run.approval_requested / run.artifact / run.completed / run.error
presence.updated
thread.updated
inbox.updated / workspace.invalidated
error { code, message }
```

All thread events carry monotonically increasing `seq` from `thread_events`.
Reconnect sends `after=lastSeq` and gets missing events; idempotent send uses
`clientMutationId`. Socket auth/token: Worker validates session cookie on
upgrade; do not trust client-provided user/role fields.

## 8. Security and correctness invariants

- Tenant isolation: every D1 query/route checks session membership; DO IDs are
  derived from server-validated IDs; R2 keys prefixed
  `workspaces/{workspaceId}/...`; no client-controlled DO names.
- Authz checks at Worker; DO re-checks role/read-only and never trusts body
  identity.
- Members cannot reach CoS/Library/workspace admin/account routes; principal
  flag derives from `account_members`/accounts.
- Read-only threads are immutable to participants/agents; only trusted internal
  import writes.
- Secrets: never in prompts/messages/browser/logs; Worker-side injection only;
  audit secrets access; session/invite tokens stored hashed.
- Idempotency/ordering: `requestId`/`clientMutationId` dedupe; thread `seq`
  ordering; run transitions guarded/terminal statuses protected (same lessons as
  BoardAgent state-machine audit).
- D1 summary writes are derived projections; ThreadAgent event log/messages are
  source of truth for a thread; reconnect/refetch reconciles D1 lists.
- Validate all inputs with Zod; cap message/attachment sizes; rate-limit/abuse
  guards later.

## 9. Local dev and test layout

```text
packages/shell-api/
  package.json
  wrangler.jsonc
  tsconfig.json
  migrations/0001_init.sql
  src/
    index.ts
    app.ts
    env.ts
    contracts/
      tenancy.ts threads.ts messages.ts runs.ts transport.ts resources.ts
    auth/          session.ts routes.ts middleware.ts dev-user.ts
    tenancy/       accounts.ts workspaces.ts memberships.ts invites.ts authz.ts
    routes/        http routes + ws upgrade
    workspace/     WorkspaceDO.ts, events.ts
    thread/        ThreadAgent.ts, runtime.ts, tables.ts, events.ts, sockets.ts, tools.ts
    cos/           CoSAgent.ts, runtime.ts, tools.ts, prompts.ts
    computers/     ComputerDO.ts, sprites.ts, tickets.ts (later)
    resources/     registry.ts, link-contracts.ts (stub)
    db/            migrations helper/queries
    transport/     protocol.ts, replay.ts
  tests/           contracts/authz/event-folding; DO integration tests
```

Commands planned:

```bash
bun run --filter @uikit/shell-api db:migrate:local
bun run --filter @uikit/shell-api dev -- --port 8788   # or wrangler dev --port 8788
```

D1/R2/DO names are isolated (`uikit-shell`, `uikit-shell-assets`,
`uikit-shell-api`). Do not use existing Jam bindings or migrations.

Testing:

- Pure `.ts` modules (authz rules, event folding, contracts, replay) get
  `node:assert/strict` unit tests.
- Worker/DO integration tests (Miniflare/Workers Vitest) for thread event
  ordering, replay after seq, idempotent sends, read-only rejection,
  principal/member 403 boundaries, invite acceptance.
- Keep new packages' typecheck/lint/test in root verification when added;
  don't break existing `bun run verify`.

### 6.5 Sandbox implementation status (2026-12-16)

- User-facing vocabulary is **sandbox**; never expose the infrastructure
  provider name in contracts, resources, tool names, prompts, errors, or UI.
- Workspace setup creates a default sandbox: a `resources` row (`kind =
  'sandbox'`, `config_json.default = true`) paired with a `computers` row
  holding the provider-side name. `ensureWorkspaceSandbox()` is the reusable
  provisioning hook; dev seed provisions Acme's default + Research sandbox and
  Northwind's default sandbox.
- Thread context selects sandboxes with `thread_resource_links` rows. New
  threads link the chosen `sandboxIds` (default workspace sandbox when
  omitted); snapshot resource links include `isDefault` and provider `status`
  for sandbox cards in the right context sidebar.
- `shell-api/sandboxes/client.ts` wraps provider lifecycle (`ensure`, REST exec,
  file read/write/list) without importing Jam modules. `tools.ts` exposes
  `sandbox_exec`, `sandbox_read`, `sandbox_write`, `sandbox_list`, and
  `sandbox_delete`; `createSandboxToolRegistrations()` wraps them as pi-durable
  `ToolRegistration`s. `ThreadAgent` opens `PiHarness` + `Lifecycle` over its DO
  SQLite storage, installs the sandbox extension/tools, resumes/submits root
  sessions, and watches `pi.live` + entries to mirror streaming thinking, tool
  cards, and text into its thread event log and WebSocket sockets. `pi.live`
  tool slots and assistant/tool-result entries map to the same `tool` message
  parts rendered by the UI.
- Web tools: `ThreadAgent` installs `webSearchTool` and `webFetchTool` from
  `agents/websearch/pi` and `agents/webfetch/pi`; both run through the same
  pi-durable registry as the sandbox tools and render as tool cards.
  `web_fetch` uses `env.AI` for Markdown conversion; fetched content is wrapped
  in untrusted-content tags and the prompt tells the model to treat it as
  untrusted. `web_search` uses the native Workers AI web search through AI
  Gateway (`ceramic`) when available, and falls back to the open Mwmbl index
  (`api.mwmbl.org`, JSON) when the gateway has no provider key/credits
  (`web_search_byok_not_configured` / `web_search_payment_required`). The
  source is implemented in `shell-api/src/web/search.ts` and tested with
  pure parsing + mocked fetch tests.
- Local secret: `SPRITES_TOKEN` (provider API token) lives in gitignored
  `packages/shell-api/.dev.vars`; `.dev.vars.example` documents it.
- `POST /api/shell/workspaces/:workspaceId/sandboxes` (principal only) creates
  the D1 resource/computer rows and immediately provisions the provider sandbox
  (rolls back rows on provisioning failure). `POST
  /api/shell/threads/:threadId/sandboxes` links an existing workspace sandbox
  into a non-read-only thread (principal only). `GET
  /api/shell/workspaces/:id/home` also returns `sandboxes` and non-sandbox
  `resources` for the Library view.

### 6.6 Real auth, workspaces, invites, and deployment (2026-12-16)

- **Google OAuth:** `GET /api/auth/google/start` sets a signed `shell_oauth_state`
  cookie (HMAC via `SESSION_SECRET`) and redirects to Google; callback is
  `GET /api/auth/callback/google` (production redirect URI
  `https://breezy.zsx.app/api/auth/callback/google`). Verified Google profile
  emails are linked via `oauth_accounts` and users are stored in `users`.
- **Sessions:** `shell_session` cookie (HttpOnly, SameSite=Lax, Secure in
  production) maps to a SHA-256-hashed row in `sessions`. `POST
  /api/auth/logout` deletes it. `/api/shell/*` and invite acceptance require a
  valid session; `GET /api/auth/providers` is public. `POST
  /api/auth/dev-login` exists only when `ENVIRONMENT !== "production"` (local
  dev/testing; accepts optional `{email,name}` for multi-user local tests).
- **Provisioning:** first login creates a principal account, a personal
  workspace (`"{name}'s workspace"`), a default sandbox resource/computer row,
  and the principal-only CoS thread linked to that sandbox. Existing users
  without an account are repaired on login. No demo/seed data ships in
  production; the remote D1 starts empty.
- **Invites:** principal-only invite creation stores a hashed token in
  `invites` and returns `acceptUrl` (`{AUTH_ORIGIN}/invite/{token}`). Public
  `GET /api/invites/:token` previews the invite; authenticated `POST
  /api/invites/:token/accept` requires the signed-in email to match the invite
  email, then adds the user to `account_members` (member) and `thread_members`
  and marks the invite accepted. Members see only the shared workspace/thread
  (`role: member`, no CoS/Library/invite/workspace actions).
- **Deployment (`packages/shell-api/wrangler.jsonc`):** Worker
  `uikit-shell-api`, custom domain `breezy.zsx.app`, assets directory
  `../shell-ui/dist` with SPA fallback and `run_worker_first: ["/api/*"]`,
  `ENVIRONMENT=production`, `AUTH_ORIGIN`/`SHELL_APP_ORIGIN` =
  `https://breezy.zsx.app`, D1 `uikit-shell`
  (`14fc5150-17fd-4fe1-9cb4-c9d406289399`), R2 `uikit-shell-assets`, DO
  bindings unchanged. Secrets set: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
  (same client as Jam), `SESSION_SECRET`, `DEEPSEEK_API_KEY`, `SPRITES_TOKEN`.
  Migrations `0001_init.sql` + `0002_oauth_accounts.sql` applied remotely.

## 10. Deferred backend work

- Library/resource implementations (sites, skills, connectors, jam boards,
  designs, files, mailboxes, vaults/secrets, computers management UI).
- Jam board resource/embed adapter.
- Fly Sprites `ComputerDO` implementation and vault secret injection.
- Production OAuth/passkeys if not in first slice; billing/quotas.
- PWA push notifications and offline sync endpoints.
- CRDT/co-editing for rich docs/jam boards (separate design later).

## 11. MCP resources/tools + CoS workspace tools (2026-12-16)

- **Shared service layer (`src/mcp/service/`):** permissions mirror the signed-in
  actor (principal vs member): read overviews/digests/threads/messages,
  teammates, pending invites, Library resources + links, audit events; manage
  projects, threads (create/update/delete/send message), invites
  (create/revoke), thread/workspace member removal, non-sandbox Library
  resources (create/update/delete/link/unlink), sandboxes (create), workspace
  rename. Every mutation writes `audit_events`. Member tokens can read only
  workspaces/threads shared with them and cannot list teammates/invites/Library
  or perform principal mutations.
- **External MCP server:** `POST/GET /api/mcp` (Streamable HTTP, stateless,
  `@modelcontextprotocol/server` + `agents/mcp/server`) exposes 28 tools plus
  static resources (`shell://workspace/{id}/overview|digest|threads|library|teammates|invites`,
  `shell://thread/{id}`). Auth is `Authorization: Bearer shmc_…` token or
  session cookie; tokens are stored hashed in `mcp_tokens` (migration
  `0003_mcp_tokens.sql`) with last-used timestamps. Token management:
  `GET/POST/DELETE /api/shell/mcp-tokens`; Library → Agent access UI creates,
  copies URL+token, lists and revokes tokens.
- **CoS:** for `kind='cos'` threads, ThreadAgent installs all workspace tools
  (same descriptors as MCP, zod schemas converted to JSON Schema) with the
  principal actor and a CoS system prompt. CoS can spring-clean/organize
  projects/threads, fix access (invite/revoke/remove), share/unlink Library
  resources, follow up via `send_thread_message` (posts as the principal and
  starts a reply run), and summarize work/blockers from digest + thread reads.
- **Workspace events:** added `thread.deleted` on workspace WS/engine so
  agent-driven thread deletion updates open home views; audit viewer/
  approvals remain future work.

## 12. Attachments + PWA push notifications (2026-12-16)

- **Attachments:** migration `0004_attachments.sql` adds `thread_files` (R2 key,
  name, mime, size, source, creator). `POST /api/shell/threads/:id/files`
  accepts multipart uploads (≤15 MB), stores bytes in R2, writes the file row,
  and posts a real thread message with a `file` part (plus optional caption) to
  the ThreadAgent. `GET /api/shell/files/:id` checks thread access and streams
  the R2 object with inline/download disposition. Message contract adds
  `zFilePart`; `messageText` includes `[File: name]` for agent context.
- **Agent delivery:** `attach_file` tool (sandbox extension) reads a file from a
  linked sandbox via base64, stores it in R2, and appends an agent file message
  to the thread (broadcast + summary update). Prompt tells Breezy to attach files
  instead of pasting huge contents.
- **PWA:** build emits `manifest.webmanifest`, icons (192/512/maskable/apple),
  and `public/sw.js` (static/runtime cache, offline navigation fallback, push
  and notificationclick handlers that deep-link to
  `/?workspace=…&thread=…`). Service worker registers from `main.tsx`.
- **Web Push:** migration `0005_push_subscriptions.sql` stores subscriptions per
  user (`endpoint`, `p256dh`, `auth`). Secrets: `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Routes under `/api/shell/push`:
  `GET /config` (enabled + public key), `POST /subscribe` (upsert by endpoint),
  `POST /unsubscribe`, `POST /test` (send test to current user's devices; optional
  `{workspaceId}` links to that workspace inbox after access check).
  `src/push/webpush.ts` implements RFC 8291 aes128gcm + VAPID ES256 with
  WebCrypto; `src/push/links.ts` builds canonical `/a/<workspaceId>/threads/<threadId>`
  links plus Studio comment links (`studio`, `artifact`, `studioVersion`,
  `comment`). ThreadAgent calls `notifyThreadReply` via `ctx.waitUntil` for agent
  messages to all thread collaborators + principal, pruning 404/410 endpoints.
  Profile menu exposes Enable / Turn off / Send test notification with browser
  permission + PushManager subscription flow. All push payloads pass through
  `push/plain-text.ts` (`sanitizePushPayload`) to strip Markdown/HTML formatting
  and collapse/truncate bodies to 160 plain-text characters before delivery.
- **Stacked thinking fix:** ThreadAgent reconciles stale `running`/`queued` run
  records against `harness.pending()` on snapshot/postMessage (marking
  interrupted runs completed/aborted/error and broadcasting run events), and
  the thread timeline renders only the latest active run card.

## 13. Library workspaces + workspace detail + KasmVNC desktop (2026-12-16)

- **Wording:** UI standardises runtime environments as **workspaces** (instead of sandbox/computer) across Library, thread context, dialogs, status/tool labels. Default runtime name is now `Workspace`; migration `0007_rename_default_workspace.sql` renames legacy `Workspace sandbox` rows.
- **Provider fix:** Sprite names now strip trailing `-` after the 63-char cap (`sandboxName`/`spriteNameFor`), fixing 400 create failures for long workspace/sandbox IDs.
- **Library landing:** single **Workspaces** group with count, workspace tile grid, plus tile + New workspace dialog, per-card `...` actions (Open, Open desktop, Rename, Delete); Resources + MCP groups retained.
- **Detail APIs** under `/api/shell/workspaces/:workspaceId/sandboxes/:sandboxId` (principal-only, thread-style access guard):
  - `GET /files` — recursive `/workspace` file listing (depth 6, up to 2,000 entries) via `find`.
  - `GET /runtime` — live metrics (CPU %, vCPU cores, memory used/total, disk used/total), provider service states, and listening ports (`ss -ltnpH`) with hostname/port/path/url. KasmVNC is shown under the desktop proxy host.
  - `GET /api/shell/workspaces/:workspaceId/team` — principal-only members + pending invites for Library Teammates category.
  - `PATCH /` rename; `DELETE /` delete (promotes another default; keeps ≥1 workspace; removes Sprite, D1 rows, desktop row; audit events).
  - `POST /desktop` — ensure/poll desktop provisioning (body `{retry}` to retry failed setup).
  - `POST /desktop/session` — returns desktop proxy URL and sets signed HttpOnly `shell_desktop` cookie (`Domain` only when configured for matching origin).
- **KasmVNC bootstrap (`src/workspaces/desktop-assets.ts`):** on demand via Sprite service `shell-desktop-setup`: installs Chrome, KasmVNC 1.5.0, openbox/feh/ImageMagick/xterm/fonts/dbus/xdotool; writes `~/.vnc/kasmvnc.yaml`, `kasmvnc.sh`, `xstartup`, `dbus-svc.sh`, `chrome.sh`, `chrome-svc.sh`; sets per-workspace KasmVNC Basic credential (`sandbox_desktops`, migration `0006_sandbox_desktops.sql`), generates TLS cert/wallpaper, creates `dbus`, `kasmvnc` (HTTP port 8080), `computer-chrome` services; readiness via marker files + setup log tail. Worker deletes setup service once ready/failed.
- **Desktop proxy:** custom domain route `desktop.breezy.zsx.app` (same Worker; `DESKTOP_ORIGIN`, `DESKTOP_COOKIE_DOMAIN=.breezy.zsx.app` production vars; local `DESKTOP_ORIGIN=http://localhost:8788`). `src/index.ts` dispatches desktop-origin requests to `handleDesktopRequest`, which verifies the signed `shell_desktop` session, resolves the workspace Sprite, injects KasmVNC Basic auth, sets Sprite URL auth to `public`, and proxies HTTP + WebSocket root paths (`/`, `/websockify`, `/app/*`, `/core/*`, `/assets/*`). Iframe embeds KasmVNC in workspace detail.

## 14. Schedules / reminders (2026-12-16)

Minimal design built directly on the existing `Lifecycle` job queue + `PiHarness` primitives (no D1 schedule table, no new DO tables, no `setAlarm()`):

- **Storage/timers:** each thread (including the static CoS thread) stores its schedules as **host jobs** in its `ThreadAgent` Lifecycle queue (`lifecycle.jobs.push({ id: "sch-…", fn: "shell.schedule", time, payload })`). `Lifecycle` already owns the DO's single alarm and shares it with `PiHarness`. Payload holds `title`, `prompt`, `recurrence`, `timezone`, `createdBy`.
- **Operations:** create = `jobs.push`; edit = push same id; cancel = `jobs.cancel`; list per-thread = `jobs.list()` filtered by `fn`; account/workspace list = `GET /api/shell/workspaces/:id/schedules` fans out to all workspace threads from D1 (including CoS) via internal `GET /schedules` and merges/enriches with thread title/kind. No D1 schedule catalog.
- **Recurrence (`src/schedules/recurrence.ts`):** pure timezone-aware next-occurrence engine using IANA timezone + `Intl.DateTimeFormat` (DST-safe): `once` (at epoch ms), `daily`, `weekdays` (Mon–Fri), `weekly` days, `interval` seconds. `onJob` returns `{ rescheduleAt }` for recurring schedules; one-shot jobs disappear when they complete; missed occurrences skip forward to next future time.
- **Delivery (`ThreadAgent.deliverScheduledPrompt`):** appends an idempotent `authorKind: "system"` thread message (`clientMutationId = scheduleId:job.time`); when the session is busy, calls `harness.submit(prompt, { whenBusy: "steer", operationId: occurrenceKey, entry: { kind: "shell.schedule", data }, onAbort: "keep" })` so it joins the current run after the current tool round; when idle, starts a normal run via `startRun` with deterministic run id and the same scheduled entry/operation id. Prompt tells the model the scheduled instruction is due now. `notifySummary` updates inbox/thread summary.
- **Agent tools:** `schedule_create`, `schedule_list`, `schedule_cancel` registered in every thread (including CoS); a dynamic `clock` prompt section provides current UTC time; tool timezone defaults to UTC. Prompt asks the model to clarify timezone if needed.
- **API/UI:** `GET/POST/DELETE` workspace schedule routes (principal-only); thread-scoped member-safe `GET/DELETE /api/shell/threads/:threadId/schedules(/ :scheduleId)` backed by `getThreadAccess`; DO enforces cancel ownership (creator or workspace principal); Thread context panel Schedules section; Library Schedules tile/category; scheduled system messages styled as Scheduled cards. Create via agent tool in a thread; no direct create dialog yet.
- **Delivery safety:** `onJob` now checks target thread still exists and is not read-only before delivering; if missing/read-only the job completes without rescheduling. Scheduled idle runs reset principal flag so tools act as creator only.

## 15. Library skill management (2026-12-16)

- **No built-in skills currently exist**: no `SKILL.md` files in the repo, no seeded `kind='skill'` resources, and ThreadAgent does not yet load skills into prompts (Cloudflare Agents `agents/skills` + PiHarness `skills()` extension are available but not installed).
- Skill management uses existing `resources` rows with `kind='skill'` and `config_json = { description, instructions }` — no new table/migration.
- Principal-only CRUD API:
  - `GET /api/shell/workspaces/:workspaceId/skills`
  - `POST /api/shell/workspaces/:workspaceId/skills`
  - `PATCH /api/shell/workspaces/:workspaceId/skills/:skillId`
  - `DELETE /api/shell/workspaces/:workspaceId/skills/:skillId` (also deletes `thread_resource_links`)
  - duplicate skill names (case-insensitive) return 409; mutations audit as `resource.created/updated/deleted` with `kind: "skill"`.
- Skills are stored as Library resources and will be linkable/usable by agents in a follow-up (agent skill injection/linking); Library tile count uses the skills API.

## 16. AI Hero built-in skills + skill linking/consumption (2026-12-16)

- **AI Hero skills bundled:** 27 published skills from [AI Hero](https://www.aihero.dev/skills) / [mattpocock/skills](https://github.com/mattpocock/skills) (MIT, Copyright (c) 2026 Matt Pocock), commit `0cf239c83ccd814b53e8d526dd7bef0e9a49aca3`, scope `skills/engineering` (20) + `skills/productivity` (7). Stored in `src/skills/aihero/aihero-skills.json` (+ LICENSE/README/source.json); excludes `agents/openai.yaml` client metadata. Frontmatter descriptions/body and 24 bundled resource files parsed via `agents/skills` `parseSkill`.
- **Library:** `GET /workspaces/:id/skills` merges custom `resources(kind='skill')` rows with 27 virtual built-in entries (`id: builtin:aihero:<name>`, `builtIn: true`, `source: "AI Hero"`, `resourceCount`). Built-ins are read-only (not editable/deletable); custom names cannot collide with built-in names.
- **Agent consumption:**
  - `ThreadAgent.installTools()` installs the `agents/skills` pi extension via `skills([aiheroSkillSource()])` using `manifest` — exposes `activate_skill` and `read_skill_resource` tools plus the `skills` system prompt catalog to every thread (including CoS). All 27 are model-invocable (source `disable-model-invocation` is not carried into the manifest) so users can type `/skill` or ask Breezy to activate one.
  - Custom workspace skills shared into a thread (`thread_resource_links` + `resources.kind='skill'`) are injected by a dynamic `thread-skills` prompt section rendered per generation via `loadThreadSkills` + `renderThreadSkillsPrompt` (only those with `access.use !== false`), so edits/links take effect without restarting the DO.
- **Skill linking API (principal-only):** `POST /api/shell/threads/:threadId/resources` (`{resourceId, access?}`) and `DELETE /api/shell/threads/:threadId/resources/:resourceId` call existing `linkResourceToThread`/`unlinkResourceFromThread` (audited `thread.resource_linked/unlinked`).

## 17. Chief of Staff custom system prompt (2026-12-16)

- Replaced the generic CoS workspace-manager prompt in `src/mcp/cos.ts` with a custom chief-of-staff operating prompt:
  - **Triage → delegate → organize → follow up → synthesize** operating loop.
  - Prioritises delegation: create/find the right thread, put it in the right project, send a real brief via `send_thread_message` (new threads only start on message), link resources/skills, one workstream per thread.
  - **Back-and-forth with agents:** `read_thread` to inspect replies/run status; send focused follow-ups; challenge vague results, reconcile disagreements, surface tradeoffs; use `schedule_create` in CoS for check-ins instead of busy-looping.
  - **Workspace organization:** projects for related threads, move unfiled threads, improve titles, link resources/skills; confirm destructive/high-impact actions.
  - **Consumable synthesis:** TL;DR first, status by project/thread (done/in progress/waiting/blocked), decisions/evidence, risks/disagreements, recommended next actions/owners; cite thread/project names + ids; no raw log dumps.
  - **Always available:** respond now with best status; delegate/schedule longer work and state what is running and when CoS will report back; proactive flagging of stale/unowned/blocked/overlapping work; periodic briefings via schedules.
  - Tool map (inspect / organize & delegate / access / personal work) and guardrails (inspect before mutate, real ids, audit-logged, confirm destructive, never claim unconfirmed tool effects).
- CoS composer placeholder updated to “Ask your Chief of Staff to delegate, organize, or brief you…”.
- Added `tests/cos-prompt.test.ts` covering key behaviours.

## 18. Studio/Drive artifacts + preview hosting + comments foundation (2026-12-16)

- **Migration 0008_artifacts_comments.sql:** `artifacts` (workspace/project/thread, kind, title, current_version_id, created_by/at, updated_at), `artifact_versions` (entry_path, file_count, size_bytes, r2_prefix, created_by/at), `artifact_comments` (version_id, parent_id, author, body, anchor_json, status open/resolved, timestamps).
- **Storage:** snapshots stored in R2 at `artifacts/<workspaceId>/<artifactId>/<versionId>/<relativePath>`; versions immutable; publish tool creates a new version and updates current_version_id.
- **Preview origin:** dedicated `preview.breezy.zsx.app` custom domain (`PREVIEW_ORIGIN`, local `http://localhost:8788`) dispatched before desktop/assets in `src/index.ts`. `handlePreviewRequest` serves `/p/<artifactId>/<versionId>/<path>` from R2 with MIME types, CSP (allows inline/remote assets), `nosniff`, `no-referrer`, no auth cookies required; stable per-version preview URLs. Markdown paths (`.md`/`.markdown`) render through `marked` as sanitized HTML documents and carry the same preview bridge. Local dev uses `/p/` path fallback when `ENVIRONMENT !== "production"`.
- **Markdown file artifacts:** `POST /api/shell/files/:fileId/artifact` promotes a thread markdown attachment into a `doc` artifact (`art-<fileId>`) with an immutable `index.md` version copied under `artifacts/<workspace>/<artifact>/<version>/`, returning `{artifactId, versionId, title}`. Repeated opens reuse the artifact; the original thread file remains.
- **Studio artifact skill** — The built-in `studio-artifacts` skill guides Breezy to publish static websites, decks and HTML files through `publish_artifact`. Requested downloads can also use `attach_file`. The agent adds the requester’s `studioUserId` to the published artifact part so clients can open Studio selectively. The field is optional for older messages.
- **Agent publish tool:** `publish_artifact` snapshots files from a linked thread sandbox directory (default `/workspace/site`, max 100 files / 8 MB, requires entry `index.html` or `entry`) via `publishArtifactFromSandbox`, writing R2 + D1 rows, audit `artifact.published`, appending an artifact card message to the thread, and returning `{artifactId, versionId, kind, previewUrl}`. Passing `artifactId` (or same title in the thread) creates a new version of the existing artifact. `kind` is passed explicitly by the agent (`site`, `deck`, `doc`, `design`, `board`, `file`, `other`) or inferred from title/path/entry and HTML markers (meta `artifact-kind`/`artifact-type`, reveal/slide/deck markup, keyword hints; default `site`); existing `site` rows are backfilled by `0019_classify_artifacts.sql`.
- **Comment targets** — HTML previews accept a point lookup from the configured Studio parent origin and return up to 500 characters of text and a CSS selector via the supplied message port. The bridge skips form values and editable text. These fields persist in `anchor_json`. The dispatched prompt identifies the triggering comment and the root comment’s original version, text, selector, and coordinates. It treats page content as untrusted data and other open comments as context. Questions call for an explanation without publishing or resolving. Ambiguous targets call for clarification.
- **Preview top bars** — While scrolled, the HTML bridge samples the top center of the viewport and reports the lower edge of stacked fixed or sticky bars as `topInset` in CSS pixels. It skips narrow controls and full-screen layers. Older previews without this field use zero.
- **Preview dismissal** — The injected HTML bridge accepts `shell-preview:comments` from its parent window. While active, the bridge consumes a click or Escape and posts `shell-preview:dismiss-comments` to the parent. Studio verifies the frame source and origin. The metrics response acknowledges the active state so Studio can remove its fallback click target and allow native scrolling.
- **Comment loop:** `artifact_comments` stored per artifact/version with optional `{x,y}` viewport anchor (percent), selector/text metadata; `loadThreadOpenComments` + `renderArtifactCommentsPrompt` inject open human comments into ThreadAgent context dynamically; agent tool `resolve_artifact_comment` marks them resolved. Push notifications for comments are wired via `notifyArtifactComment`.
- **Comment-to-agent loop (2026-12-19):** `POST /artifacts/:artifactId/comments` accepts `sendToAgent` and auto-tags untagged bodies with `@Breezy` (`tagCommentForAgent`); comments mentioning `@Breezy` / `@Claude` (legacy `@Astra` accepted) or sent with `sendToAgent: true` dispatch a `comment-agent` request to `ThreadAgent` (`dispatchCommentAgent` → `https://thread.internal/comment-agent`). ThreadAgent resolves the root comment, creates an `agent-breezy` reply comment in the same thread, appends an `artifact.comment` system notice, and starts a run with `commentAgentPrompt`; `runPiTurn` progress/finish hooks update that reply comment live through D1 + `artifact.comment.updated` events, ending with the agent's final response or failure text. Agent-authored comments are excluded from open-comment prompt injection.
- **API routes:**
  - `GET /api/shell/workspaces/:workspaceId/artifacts` (principal: all workspace artifacts; member: only artifacts in threads they belong to; filters `q`, `kind`, `projectId`, `threadId`).
  - `GET /api/shell/threads/:threadId/artifacts` (thread access).
  - `GET /api/shell/artifacts/:artifactId` (detail with versions + comments).
  - `POST /api/shell/artifacts/:artifactId/comments`; `PATCH /api/shell/artifacts/:artifactId/comments/:commentId` (status open/resolved; author or principal).
  - `PATCH /api/shell/artifacts/:artifactId` (rename, principal/creator); `DELETE /api/shell/artifacts/:artifactId` (principal/creator; removes D1 rows + R2 objects).
  - All mutations audited (`artifact.*`). MCP artifact tools not yet added.

## 19. Project DESIGN.md style guides (2026-12-16)

- Uses the Breezy/OpenDesign **`DESIGN.md`** convention as the project style-guide format (markdown sections: visual theme, color, typography, spacing, components, motion, voice, anti-patterns).
- **Migration 0009_project_style_guides.sql:** `project_style_guides(project_id PK, workspace_id, name default 'DESIGN.md', content, updated_by, created_at, updated_at)`.
- **API:**
  - `GET /api/shell/workspaces/:workspaceId/projects/:projectId/style-guide` (any workspace member).
  - `GET /api/shell/workspaces/:workspaceId/style-guides` (principal; lists configured project guides for Library).
  - `PUT /.../style-guide` (principal; body `{name?, content}`), `DELETE /.../style-guide` (principal); audited `project.style_guide_updated/cleared`.
- **Agent context:** ThreadAgent has a dynamic `project-style-guide` prompt section rendered per generation via `getStyleGuideForThread` + `renderProjectStyleGuidePrompt`, injecting the active project's DESIGN.md into every thread (including CoS) in that project, taking precedence over generic design defaults.
- **Agent tool:** `set_style_guide` lets the principal/CoS create or update a project's DESIGN.md (defaults to current thread's project; optional `projectId` lets CoS set any workspace project's guide; principal only); output updates next turn.
- **UI:** Removed from the Studio header; **Library → Style guides** lists projects and opens `StyleGuideDialog`, and thread context **Assets** shows the project `DESIGN.md` row when present (Name + DESIGN.md markdown editor/placeholder, Save/Clear; read-only for members).

## 20. Sites: expose sandbox ports at <slug>.breezy.zsx.app (2026-12-16)

- **Domain model:** `<slug>.breezy.zsx.app` (first-level subdomain under the existing `*.breezy.zsx.app` Universal SSL wildcard). `sites.breezy.zsx.app` etc. are reserved. Worker route `*.breezy.zsx.app/*` dispatches site hosts in `src/index.ts` before desktop/app fallback. **DNS requirement:** a proxied wildcard DNS record `*.breezy.zsx.app` must exist in the `zsx.app` zone for the route/cert to resolve.
- **Migration 0010_sites.sql:** `sites(id, workspace_id, project_id?, thread_id?, sandbox_id, slug UNIQUE, port, title, created_by, created_at, updated_at)` + `sandbox_portals(sandbox_id PK, workspace_id, secret, created_at)`.
- **Sandbox portal:** Sprites allows only one service with `http_port`, and routes the Sprite URL to that service. `ensureSitePortal` installs `/home/sprite/shell-sites/portal.py` as Sprite service `shell-sites` with `http_port: 18080` (python3 stdlib asyncio HTTP/WebSocket raw proxy). If another service (KasmVNC) had `http_port`, it is updated to remove it; desktop proxy now sends `X-Shell-Target-Port: 8080` (+ `X-Shell-Portal-Secret` when portal exists) through the Sprite URL. Fresh desktop bootstrap no longer sets `--http-port 8080` (Sprite default port 8080 still serves it until portal exists). Portal requires a per-sandbox secret header, proxies to loopback target port, strips Shell cookies, preserves WebSocket upgrades, sets external Host/X-Forwarded-Host, and has a public `/__shell_portal/health` endpoint. Local dev uses path fallback `/__site/<slug>/...` on the local Worker (site URLs are `http://localhost:8788/__site/<slug>/` in development).
- **Proxy:** `src/sites/proxy.ts` looks up site by slug from host, gets Sprite URL, sends `X-Shell-Target-Port` + portal secret, strips `shell_*` cookies, forwards method/body/headers, `redirect: manual`, returns upstream response. Public endpoint is HTTP/HTTPS + WebSocket only (no raw TCP/UDP). Unlisted-by-URL/public; principal-only create/remove; audit `site.created/updated/deleted`.
- **Agent tools + skill:** `expose_port` (`{port, slug?, title?, sandbox?}`; validates port listening via `ss`, checks slug, installs portal, inserts row, returns URL), `list_sites`, `remove_site`. `sandboxSystemPrompt` updated; bundled `expose-sites` skill via `sitesSkillSource()` (piSkills) explains bind 0.0.0.0, verify with curl, run persistent Sprite service for long-lived apps, multi-port subdomains, Vite allowedHosts, and not exposing secrets. Principal only for create/remove.
- **API:** `GET /api/shell/workspaces/:workspaceId/sites` (principal all; member thread-scoped), `GET /api/shell/threads/:threadId/sites`, `POST /api/shell/workspaces/:workspaceId/sites`, `GET/PATCH/DELETE /api/shell/sites/:siteId`.
- **UI:** Library → Sites now lists live sites (URL/host, port, thread, copy/open/remove) via `SitesCategoryView`; tile count fed from workspace sites. Threads still show artifact previews in Studio; live servers use Sites.

### Sites follow-up (2026-12-16)

- **MCP + CoS tools:** `list_workspace_sites`, `expose_workspace_site`, `update_site`, `delete_site` in `shellManageTools` (`src/mcp/service/manage-sites.ts`) so MCP clients and CoS can list/clean up/manage site exposures; CoS prompt updated.
- **Library Sites UI polish:** edit dialog (title + slug + host preview) and in-app remove confirmation dialog (ui-sdk Dialog) instead of browser confirm; copy/open links preserved.

## 21. Contextual visual response widgets (2026-12-17)

- **Contracts (`contracts/widgets.ts`):** `widget` message part with discriminated union `weather` / `team` / `sites`; flat `zShowWidgetArgs` + `parseWidgetArgs` validation helper. Added to `zMessagePart`.
- **Agent tool `show_widget`:** registered in ThreadAgent shell tools; schema covers weather (location, temperature, unit C/F, condition, high/low/summary), team (title/subtitle, members name/role/status/picture), sites (title/subtitle, sites title/url/status). Tool returns a short confirmation; `pi-parts` converts valid `show_widget` tool calls into persisted `widget` message parts (no noisy tool row) and ignores their tool result.
- **Prompting:** `sandboxSystemPrompt` instructs Breezy/CoS to call `show_widget` for weather/team/sites answers in addition to brief text. New `workspace-team` dynamic prompt section lists workspace members/roles for the principal so team answers/cards use real people.
- **Thread summary text:** `messageText` summarizes widget parts for inbox/summary lines (`[Weather: …]`, `[Team: names]`, `[Sites: titles]`).

## 22. Workspace member picker, live workspace events, and access notifications (2026-12-17)

- **Existing workspace members → thread:** `POST /api/shell/threads/:threadId/members` (`{userId}`) adds an account member directly to `thread_members` (principal only, writable normal threads; validates workspace membership and duplicate). Audited `thread.member_added`; broadcasts `thread.updated`; new CoS/MCP tool `add_thread_member`. No email needed for people already in the workspace.
- **InviteDialog:** fetches workspace teammates via `GET /workspaces/:id/team` and shows a "People in this workspace" list (avatar, name, email, role, Add button) filtered to non-members/self; Add grants immediate access and refreshes the active snapshot + workspace collaborator count. Existing "Invite someone new" email link flow remains below for external people.
- **Web Push on access:** `notifyThreadAccess` in `push/store.ts` sends a push notification to the added user ("Added to “<thread>” — <actor> gave you access…") with deep link to the thread; best-effort, doesn't block add.
- **Push workspace changes to sidebar:** added `project.created`, `project.updated`, `project.deleted`, and `workspace.refresh` workspace events (`contracts/transport.ts`). `manage-projects` now emits project events (and thread updates for threads moved to Unfiled on delete); CoS-created/renamed/deleted projects appear in the sidebar live without reloading. Frontend `applyWorkspaceEventToHome` handles project CRUD; `useWorkspaceEvents` intercepts `workspace.refresh` to refetch the workspace home (used by resource mutations, sandbox create/rename/delete, workspace rename).

## 23. Reusable copy-link thread invites (2026-12-18)

- Migration `0011_invite_links.sql` adds `invites.kind` (`email` default, `link`).
- `create_invite` (HTTP `POST /api/shell/threads/:threadId/members/invite` and MCP) accepts an optional email. Without email it creates a `link` invite with empty stored email; `acceptUrl` points to `/invite/:token`.
- Preview returns `kind` and nullable `email`. `link` invites stay `pending` until expiry and accept any signed-in user repeatedly (no `accepted_at` update); `email` invites keep single-use email binding and mismatch 403 / accepted 409 behavior.
- Pending invite lists expose `kind` and nullable `email`; workspace team UI labels link invites "Anyone with link / Share link".

## 24. First-class workspace management (2026-12-18)

- `POST /api/shell/workspaces` (create), `PATCH /api/shell/workspaces/:id` (rename), `DELETE /api/shell/workspaces/:id` (delete) via `workspaces/management.ts`; all principal-only, audited (`workspace.created`/`workspace.renamed`/`workspace.deleted`).
- Create validates name (trimmed, max 80, case-insensitive uniqueness in account), provisions a workspace with its default sandbox and CoS thread (`provisionWorkspaceForAccount`).
- Rename validates name/uniqueness and broadcasts `workspace.updated` (+ `account.refresh`). Delete requires at least one other workspace in the account, deletes workspace R2 prefixes (`artifacts/{id}/`, `thread-files/{id}/`), cascades D1 rows (threads, thread members, invites, projects, resources, computers, artifacts/comments/versions, sites/portals, files, style guides, sandbox desktops), and best-effort deletes sandbox sprites.
- MCP adds `create_workspace` and `delete_workspace`; `rename_workspace` now uses the shared service. Tool count 41.

## 25. Workspace images (2026-12-18)

- Migration `0012_workspace_images.sql` adds `workspaces.image_key` and `workspaces.image_updated_at`. Workspace payloads include `imageUrl` (`/api/shell/workspaces/:id/image?v=<updatedAt>`) or null.
- `PUT /api/shell/workspaces/:id/image` (multipart `file`; PNG/JPEG/WebP/GIF ≤2 MB; principal only) stores in R2 under `workspace-images/{workspaceId}/`, replaces/deletes old key, refreshes validations, audits `workspace.image_updated`. `DELETE /api/shell/workspaces/:id/image` removes the image and audits `workspace.image_removed`. `GET /api/shell/workspaces/:id/image` serves it to workspace members (`private, max-age=300`). Workspace deletion also removes the `workspace-images/{id}/` R2 prefix.

## 26. PWA auto-reload (2026-12-18)

- Static assets now include `/version.json` (per-build `{version}`, no-cache) generated by the shell-ui Vite plugin; `/sw.js` is transformed per build (`shell-pwa-<build>` cache) and served no-cache. No API changes.

## 27. Unified mutations and realtime events; first-class projects (2026-12-18)

- **Shared mutation services:** HTTP routes and MCP tools now call the same domain services for projects (`manage-projects.ts`), threads create/update/delete (`manage-threads.ts`), invites create/revoke/members (`manage-access.ts`), library resources (`manage-library.ts`), and workspaces. Duplicate route-level thread/invite writes removed from `routes/shell.ts`.
- **New HTTP routes:** `POST/PATCH/DELETE /api/shell/workspaces/:workspaceId/projects[/:projectId]` (`routes/projects.ts`), `PATCH/DELETE /api/shell/threads/:threadId`, `DELETE /api/shell/invites/:inviteId`, and `POST/PATCH/DELETE /api/shell/workspaces/:workspaceId/resources[/:resourceId]` (`routes/resources.ts`).
- **Workspace event stream (`/api/shell/workspaces/:id/ws`):** expanded `IWorkspaceEvent` with `workspace.updated`, `workspace.deleted`, `resource.created/updated/deleted`, `invite.created/revoked`, `team.changed`, alongside existing inbox/thread/project events. `workspace.refresh` remains only for sandbox-style invalidation. Rename/image/delete workspace emit explicit events; project/thread/resource/invite mutations emit entity payloads; thread/shared member changes emit `thread.updated`; removing a workspace member emits thread updates + `team.changed`.
- **Account event stream (`/api/shell/account/ws`):** principal-only workspace create/delete and access changes broadcast `account.refresh` on the `account:<accountId>` DO; UI refetches `/me` so the workspace switcher updates live for all sessions (server still filters workspaces per user).
- **Thread event stream (`/api/shell/threads/:id/ws`):** added persistent `thread.resources.updated` events (resource link/unlink/delete) appended through the ThreadAgent internal `/events` route, replayed like other thread events. Messages/thoughts continue to stream as before; workspace `thread.updated`/`inbox.updated` keep sidebar summaries synced.
- **Thread summary projection:** open-thread UI also folds workspace `thread.updated` into `snapshot.thread` so title/read-only/collaborator changes update live without a thread reconnect; `thread.deleted` clears the snapshot.
- **Sidebar thread status projection (migration 0020):** `threads.agent_status` stores optional `working`/`approval`; `zThreadSummary.agentStatus` carries it to the client. `ThreadAgent` derives status from active SQLite runs and pending approval records (approval priority over working), serializes syncs, writes D1, and broadcasts `thread.updated` on run start/finish and approval request/resolve. The sidebar replaces participant count with a working spinner, orange approval/elicitation dot, or blue unread-Breezy dot derived from `lastAuthorName` + `inbox_reads.readThrough`.

## 28. Thread system notices (2026-12-18)

- **New message type:** `zSystemPart` (`{ type: "system", text, event? }`) added to `zMessagePart`. System notices are regular persisted `thread_messages` with `authorKind: "system"`, `authorId: null`, empty `authorName`, and a single system part. Scheduled prompts keep the existing `authorKind: "system"` + text-part shape, so UI distinguishes them by system part presence.
- **ThreadAgent internal route:** `POST https://thread.internal/system-messages` (requires `x-shell-thread-id`) validates `{ text, event?, clientMutationId? }`, dedupes by `clientMutationId`, appends a `message.created` event + saved message, and broadcasts on the thread WS; it does not call `notifySummary` (inbox summary unaffected) and system parts are ignored by model context/summary text extraction.
- **Shared helper:** `thread/notices.ts` provides `appendThreadNotice`/`appendThreadNotices` (best-effort ThreadAgent calls) and `resourceNoticeText` with friendly kind labels (`sandbox` → workspace, `jam_board` → board). Notices are emitted by:
  - resource link/unlink/re-link/update/delete on linked threads (`manage-library.ts`), including skill link/unlink and workspace/sandbox links (sandbox route now reuses `linkResourceToThread`);
  - workspace skill create/update/delete (skills route now reuses `createResource`/`updateResource`/`deleteResource`, emitting resource events and linked-thread notices);
  - invite create/revoke, direct thread member add/remove, workspace member removal, and invite acceptance (`member.joined`, skipped for repeat link acceptance by an existing member).

## 29. Durable approval flow (2026-12-18)

- **Gate:** `ThreadAgent` installs a `shell-approvals` pi-durable extension with a `beforeTool` hook for destructive/external tools (`delete_*`, `remove_*`, `revoke_invite`, `expose_*`, `update_site`, `sandbox_delete`). Non-gated/read tools run normally.
- **Durable wait:** Hook derives an args-bound signal key (`approvalArgsKey`) and deterministic approval id, reads `ApprovalSignal` (`app.approval`), memoizes a 24h deadline, and returns `{ sleep: { signals, until } }` when undecided. Every wake/recovery re-runs the hook idempotently; approvals survive DO eviction/hibernation via `PiHarness.signal()`.
- **Persistence:** `thread_approvals` table in the ThreadAgent DO stores approval id, run/task/signal key, tool/risk/title/description/redacted args preview, status (`pending|approved|denied|expired|cancelled`), timestamps, decider/reason. Snapshots merge approval parts into their runs so pending/resolved cards survive reload.
- **Resolve:** `POST /api/shell/threads/:threadId/approvals/:approvalId` (principal-only, audit `approval.approved`/`approval.denied`) and WS `resolve_approval` frame call ThreadAgent `resolveApproval`, which delivers `{ allow, by, reason? }` via `harness.signal()`. Duplicate same-decision retries are idempotent; closed/expired signals return 409/410. Denied/expired hooks block with a tool error message; approved hooks execute the tool exactly once. Stop/cancel and stale-run reconciliation mark pending approvals cancelled.
- **Events/UI:** `run.approval_requested` / `run.approval_resolved` thread events update approval parts live; Cards show risk, redacted args, status, decider/reason, and principal-only shadcn Base `Questionnaire` decision form (Approve/Deny choices + submit).
- **Direct MCP approval:** external `/api/mcp` calls to gated destructive tools use MCP multi-round-trip elicitation (`inputRequired.elicit` + `acceptedContent`), showing the redacted action preview and requiring an affirmative `approve` response before executing; declined/cancelled/absent approval returns `isError`. CoS/thread tools use the ThreadAgent hook directly.

## 30. Approval policy, push, and expiry audit (2026-12-19)

- **Workspace policy:** migration `0013_workspace_approval_policy.sql` adds `workspaces.approval_policy` (`destructive` default, or `all`). Workspace payloads carry `approvalPolicy`; `PATCH /api/shell/workspaces/:id/approval-policy` (principal-only, audited `workspace.approval_policy_updated`) updates it and broadcasts `workspace.updated` + account refresh.
- **Gate scope:** `destructive` gates destructive/external tools as before; `all` additionally gates mutating/shell tools (write risk) while read-only tools remain ungated. `ThreadAgent` reads the workspace policy when a tool is not already covered by a fixed policy.
- **Push:** new pending approvals send a best-effort Web Push to the account principal (`Approval needed: <title>`, thread deep link, tag `approval:<id>`).
- **Audit:** approval resolution audits `approval.approved`/`approval.denied` from ThreadAgent (HTTP and WS paths) using the deciding actor; expiry/cancel audits `approval.expired`/`approval.cancelled` with the system actor. Library Activity labels cover all four.
- **MCP:** direct destructive MCP tools now use multi-round-trip MCP elicitation (`inputRequired.elicit` + `acceptedContent`) with redacted argument preview and explicit approve confirmation; declined/cancelled returns an error result.

## 31. Library resource detail/edit (2026-12-19)

- `GET /api/shell/workspaces/:id/resources/:resourceId` returns `{ resource, config, configMasked, linkedThreadIds }` (principal-only). Secret/vault resources always return `config: null`, `configMasked: true`; stored secret JSON is never sent to the UI.
- Artifact previews send `access-control-allow-origin: *` (public preview assets) and support `?raw=1` to return the unmodified R2 entry file without preview bridge/markdown rendering for client-side artifact exports.
- Library resource cards open the resource dialog: rename, edit config JSON for non-secret resources, link/unlink workspace threads (using existing thread resource endpoints), and delete with inline confirmation. Changes apply through workspace events and resource system notices.
- `zi`/MCP resource CRUD remains the write path; UI uses the shared HTTP resource endpoints.

## 32. Session/device management (2026-12-19)

- Migration `0014_sessions_metadata.sql` adds `user_agent`, `ip`, `last_seen_at` to sessions; session creation (Google and dev sign-in) records request metadata.
- `GET /api/shell/sessions` lists active sessions for the signed-in user with `current`, device label (browser/platform from UA), created/expires/last-seen timestamps. `DELETE /api/shell/sessions/:id` revokes another session; `POST /api/shell/sessions/revoke-others` signs out every other device. Revoking the current session via the API is rejected (use Sign out).
- Profile menu -> **Devices & sessions** shows the session list, marks the current device, supports per-device revoke and "Sign out other devices". Passkeys/WebAuthn remain deferred (session/device management shipped first).

## 33. Paginated thread message history (2026-12-19)

- `listMessagePage` (ThreadAgent DO store) returns ascending message pages with a `nextBefore` cursor. Snapshot now loads only the latest 50 messages and includes `messagePage.nextBefore`; full history remains in the DO.
- `GET /api/shell/threads/:threadId/messages?before=<seq>&limit=<1..100>` returns `{ messages, nextBefore }` for older pages (thread-access checked, proxied to ThreadAgent). `limit` clamps to 1-100 and defaults to 50.
- `GET /api/shell/threads/:threadId/suggestions` (thread-access checked, proxied to ThreadAgent) generates 3 contextual follow-up user messages with DeepSeek flash from the recent conversation, plan, workspace/project context via `thread/suggestions.ts`; cached in `thread_meta` by event/plan/message fingerprint; returns `{ suggestions: [] }` when busy, last message is not from the agent, or generation fails (client keeps heuristic fallback).
- Live thread WS events are unchanged: new/updated messages still append to `snapshot.messages`; older pages are loaded on demand, so initial open/reload payload is bounded.

## 36. Archive instead of delete (2026-12-20)

- Migration `0022_archive.sql` adds nullable `archived_at` to `projects`, `threads`, `resources`, `artifacts`, `sites`, `project_style_guides`, and `workspace_style_guides`.
- Active workspace home filters archived projects/threads/resources (and threads under archived projects); thread resource links ignore archived resources; skill/artifact/site lists filter archived rows; public site slug lookup ignores archived sites.
- New archive operations: `POST /api/shell/workspaces/:workspaceId/projects/:projectId/archive`, `POST /api/shell/threads/:threadId/archive`, `POST /api/shell/workspaces/:workspaceId/resources/:resourceId/archive`, `POST /api/shell/workspaces/:workspaceId/skills/:skillId/archive`, `POST /api/shell/artifacts/:artifactId/archive`, and `POST /api/shell/sites/:siteId/archive`. Project/thread/resource/skill updates broadcast existing entity events with `archivedAt` so active views remove them live; audit kinds are `*.archived`.
- MCP/CoS tools renamed `archive_project`, `archive_thread`, `archive_resource`, `archive_artifact`, `archive_site`; agent tool `remove_site` is now `archive_site`. Style-guide clear endpoints archive rows and revive them on next save. Runtime workspace/account deletion remains destructive by design.

## 37. Google Workspace connector (2026-12-20)

- **Package:** `packages/connect` (`@uikit/connect`) exports the non-restricted scope catalog (`GOOGLE_REQUESTED_SCOPES`), OAuth helpers (`buildGoogleAuthUrl`, exchange/refresh/revoke, userinfo), AES-GCM `sealSecret`/`unsealSecret`, typed Google API clients, and 33 `google_*` tool definitions for Gmail labels and sending, app-created/public Calendar events, `drive.file` Drive/Docs/Sheets/Slides, and Meet space settings. See [google-connect.md](google-connect.md) for the full scope matrix and Google Cloud setup.
- **Storage:** migration `0026_google_connect.sql` adds `google_connections` (account PK, connected_by_user_id, google_email, sealed access/refresh tokens, expiry, scopes_json, needs_reconnect/last_error) and `google_app_calendars` (tracked secondary calendars created by the app). Tokens are sealed with AES-GCM keyed from `SESSION_SECRET` with account AAD; refresh is automatic and invalid grants mark reconnect required.
- **Routes:** `GET /api/shell/connect/google/start?workspaceId=&next=` (principal only; signed state cookie), `GET /api/shell/connect/google/callback`, `GET /api/shell/connect/google/status?workspaceId=`, `POST /api/shell/connect/google/disconnect` (revokes best-effort). Audited `google.connected`/`google.disconnected`.
- **Agent exposure:** `shellConnectTools` joins `shellTools`, so external MCP and CoS receive the Google tools; `ThreadAgent` installs thread-scoped registrations with principal/member gating and a dynamic Google prompt section for the principal. MCP gains principal-only resources `shell://workspace/{id}/google`, `/google-drive`, `/google-gmail`. Read-only Google tools are allowed in plan mode; destructive deletes use the durable approval gate.
- **UI:** Library → Connectors renders `ConnectorsCategoryView` with connection status, granted capability summary, limitations, Connect/Reconnect redirect, and Disconnect. Transport adds `getGoogleConnection`/`disconnectGoogle`.

## 38. Microsoft 365 connector (2026-12-21)

- **Package:** `packages/connect` (`@uikit/connect`) adds Microsoft Graph scope catalog (`MICROSOFT_REQUESTED_SCOPES`: `openid`, `profile`, `email`, `offline_access`, `User.Read`, `Mail.ReadWrite`, `Mail.Send`, `Calendars.ReadWrite`, `Files.ReadWrite`), OAuth helpers (`buildMicrosoftAuthUrl`, exchange/refresh, Graph `/me` verification), Graph HTTP client, minimal `.docx` build/extract helpers (`fflate`), and 23 `microsoft_*` tools for Outlook mail/drafts, calendars/events (optional Teams links), and OneDrive files/Word docs. See [microsoft-connect.md](microsoft-connect.md).
- **Storage:** migration `0028_microsoft_connect.sql` adds `microsoft_connections` with account PK, connected_by_user_id, provider_account_id, microsoft_email, sealed access/refresh tokens, expiry, scopes_json, needs_reconnect/last_error. Tokens use AES-GCM keyed from `SESSION_SECRET` with account AAD `microsoft-connect:{accountId}`. Microsoft Graph has no standard OAuth revoke endpoint; disconnect deletes stored tokens and audits `microsoft.disconnected`.
- **Config/routes:** `MICROSOFT_CONNECT_CLIENT_ID`, `MICROSOFT_CONNECT_CLIENT_SECRET`, optional `MICROSOFT_CONNECT_TENANT_ID` (default `common`). Routes `GET /api/shell/connect/microsoft/start`, `/microsoft/callback`, `/microsoft/status`, `POST /microsoft/disconnect` (principal-only; signed `shell_microsoft_connect_state` cookie; errors use `microsoft_connect_error`). Audited `microsoft.connected`/`microsoft.disconnected`.
- **Agent exposure:** `shellConnectTools` includes Microsoft tools; `ThreadAgent` installs thread registrations with principal/member gating and a dynamic Microsoft prompt section. MCP gains principal-only resources `shell://workspace/{id}/microsoft`, `/microsoft-calendars`, `/microsoft-drive`, `/microsoft-mail`. `microsoft_mail_send` and `microsoft_drafts_send` require external approval; draft/event/OneDrive deletes require destructive approval; read-only Microsoft tools are allowed in plan mode.
- **UI:** Library → Connectors renders Google Workspace and Microsoft 365 cards with status, capability summary, limitations, Connect/Reconnect, and Disconnect. Transport adds `getMicrosoftConnection`/`disconnectMicrosoft`.

## 34. Plan mode + Cloudflare speech transcription (2026-12-20)

- **Plan mode persistence:** migration `0021_thread_plan_mode.sql` adds `threads.plan_mode INTEGER NOT NULL DEFAULT 0`; `zThreadSummary.planMode` projects it to the UI. `PATCH /api/shell/threads/:threadId/mode` (principal-only, audited `thread.mode_updated`) updates it through `manage-threads.ts` and broadcasts `thread.updated`.
- **Plan-mode enforcement:** `ThreadAgent` renders a Plan-mode prompt section when `plan_mode` is set. The `beforeTool` hook blocks non-read-only tools (except `propose_plan`/`update_plan_step`) until the thread has an active approved plan; approving the `propose_plan` approval clears `plan_mode` so the resumed run executes in Build mode.
- **Speech config/providers:** `GET /api/shell/speech/config` returns `{ enabled, provider, wsUrl }`; Cloudflare Workers AI (`@cf/openai/whisper-large-v3-turbo`) is selected when the `AI` binding exists, with self-hosted `OXWHISPER_URL` streaming as fallback when AI is absent.
- **Transcription endpoint:** authenticated `POST /api/shell/speech/transcribe` accepts multipart `audio` (≤8 MB, WebM/OGG/M4A from native `MediaRecorder`) and `language` (`auto`/`en`/`ru`), base64-encodes bytes, calls Workers AI Whisper with `task: "transcribe"` and `vad_filter: true`, and returns `{ text }`. For `auto`, the `language` field is omitted so Whisper detects the spoken language. Browser recordings cap at 120s to keep uploads small on low-resource devices.
- **Unlimited seats:** account `seatLimit` was removed from `zAccount`/`me`; account settings no longer show seat usage. The legacy D1 `seat_limit` column remains unused.

## 35. Workspace shell WebSocket bridge (2026-12-20)

- **Route/auth:** authenticated WebSocket `GET /api/shell/workspaces/:workspaceId/sandboxes/:sandboxId/shell/ws` accepts `rows`/`cols`; principal or a thread member whose thread links that sandbox is allowed. Only principal can delete the workspace.
- **Sprites PTY upstream:** server opens an outbound WebSocket upgrade to `https://api.sprites.dev/v1/sprites/{name}/exec` with `Sprites-Api-Version: 2026-12-01`, `tty=true`, `cmd=/bin/bash -l`, `dir=/workspace`, `TERM=xterm-256color`, `COLORTERM=truecolor`; forwards raw binary terminal bytes and JSON resize frames, and forwards `session_info`/`exit` text frames. `SPRITES_TOKEN` never leaves the Worker. `tty=true` is repeated on reattach so Sprites keeps raw binary input framing instead of switching to non-TTY stream-prefixed stdin.
- **Multi-tab storage:** migration `0024_shell_tabs.sql` replaces the single-session table with `sandbox_shell_tabs` (`id`, workspace/sandbox, `session_id`, title, creator, timestamps) and migrates any existing `sandbox_shell_sessions` row into `Shell 1`. `GET/POST /api/shell/workspaces/:workspaceId/sandboxes/:sandboxId/shell/tabs` and `DELETE .../shell/tabs/:tabId` list/create/close tabs; these endpoints do not call `ensureWorkspaceRuntime`, so they never wake a sleeping Sprite. WebSocket connections carry `tabId`, reattach that tab's stored Sprites session with `id` + `output_offset=0` + `tty=true`, and clear only that tab's session on exit.
- **Suspend behavior:** the Worker holds an upstream Sprites socket only while a browser socket is attached for a tab. Closing the terminal dock closes all tab sockets; Sprites keeps the shell session for its 30s reattach grace period, then ends it and auto-suspends the Sprite after its idle timeout unless something else keeps it awake. No background poller or keep-awake hold is created by terminal tabs.
- **Lifecycle:** upstream handshake timeout is 15s; new-session `session_info` wait is 10s; `ensureWorkspaceRuntime` wakes/creates the Sprite before connecting; opening a new session audits `workspace.shell_opened`.
