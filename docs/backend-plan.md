# Backend plan: Cloudflare Worker + Durable Object per document

> Historical design plan. Paths and package names below may differ from the current implementation; see [README](../README.md) and [code-organization](code-organization.md) for the current layout.

Status: Phase 1, live sync, presence, groups, R2 uploads, Google OAuth, and passkeys deployed. Old inline-image migration and conflict-free editing are pending.  
Scope: cloud persistence, live sync, assets, sharing, migration  
Recommendation: Durable Object per document, SQLite-backed, with object-level
last-write-wins in v1. Do not start with a CRDT.

## 1. Assumptions

- The board stays client-rendered. The backend stores state and fans out changes;
  it does not render the canvas.
- Documents are independent. A document is the unit of consistency and realtime.
- V1 supports:
  - authenticated owners
  - cloud save/load
  - one or more viewers receiving live updates
  - optimistic editing with last-write-wins per object
  - share links with viewer/editor roles
- V1 does not promise conflict-free simultaneous text editing. That is a later
  Yjs/Automerge decision.
- Images must move out of inline base64 before live sync. A document full of
  data URLs is not a viable WebSocket payload.

## 2. Target architecture

```text
Browser (React/Vite)
  |  HTTPS + WebSocket
  v
Cloudflare Worker (Hono)
  |-- static app assets
  |-- auth / membership checks
  |-- /api/docs/:id/ws  -> DocDO
  |-- /api/docs/:id/assets -> R2
  |-- D1 metadata queries
  |
  +--> D1: docs, members, share links
  +--> R2: image assets
  +--> Durable Object per document: authoritative doc + live sockets
```

### Bindings

- `DOCS`: Durable Object namespace, one object per document.
- `DB`: D1 database for the document index and permissions.
- `ASSETS`: R2 bucket for uploaded images.

### Why a Durable Object per document

- Serializes writes for one document without cross-document locking.
- WebSocket hibernation keeps idle documents cheap.
- SQLite storage gives per-object rows and transactions instead of rewriting one
  giant JSON blob.
- A hot document only affects its own object.

Cross-document listing/search stays in D1. Do not scan every DO to list a user's
documents.

## 3. Data model

### D1: index and access

```sql
create table docs (
  id text primary key,
  owner_id text not null,
  title text not null,
  created_at integer not null,
  updated_at integer not null,
  deleted_at integer
);

create table doc_members (
  doc_id text not null,
  user_id text not null,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  created_at integer not null,
  primary key (doc_id, user_id)
);

create table share_links (
  token_hash text primary key,
  doc_id text not null,
  role text not null check (role in ('editor', 'viewer')),
  expires_at integer,
  created_at integer not null
);
```

D1 is the source of truth for ownership and sharing. The DO caches membership for
the life of a connection but must re-check on reconnect. D1 `updated_at` is an
indexing hint only; the DO owns the live revision.

### DO SQLite: document contents

```sql
create table meta (
  key text primary key,
  value text not null
);

-- one row per object, including position and size
create table nodes (
  id text primary key,
  object_json text not null,
  size_json text not null,
  position_json text not null,
  rev integer not null,
  updated_at integer not null
);

create table connectors (
  id text primary key,
  connector_json text not null,
  rev integer not null,
  updated_at integer not null
);

-- optional in v1; useful for audit and reconnect replay
create table op_log (
  seq integer primary key autoincrement,
  op_id text not null unique,
  client_id text not null,
  user_id text not null,
  type text not null,
  payload_json text not null,
  created_at integer not null
);

create table assets (
  id text primary key,
  r2_key text not null,
  mime text not null,
  width integer,
  height integer,
  bytes integer not null,
  created_by text not null,
  created_at integer not null
);
```

`meta` holds `schema_version`, `title`, `order_json`, `seq`, and `last_snapshot_at`.
`nodes` is the important table: object, size, and position move together so a
drag/commit is one transaction.

### Asset storage: R2 vs KV

Use **R2** as the primary store for uploaded images and other binary assets.

- KV has a 25MiB value limit, is eventually consistent, and is designed for
  small configuration/session values, not binary objects.
- R2 supports large objects, range requests, immutable object keys, lifecycle
  rules, and cheap egress. That fits images, PDFs, and future attachments.
- R2 is read-after-write consistent, so an uploaded asset is immediately safe to
  reference from the document.
- Keep the bucket private; serve assets through the Worker with membership
  checks, or issue short-lived signed URLs.

KV remains useful for small, non-authoritative caches such as share-link metadata,
feature flags, or signed URL caches. It should not be the source of truth for
document assets.

### Why not one JSON blob

A single `doc` blob forces a full rewrite and full broadcast for every 8px drag.
Rows let the DO:

- update only the moved object
- increment one revision
- broadcast one small operation
- recover independently of the rest of the document

## 4. Wire protocol

Use one WebSocket per open document tab.

### Client -> server

```json
{ "t": "hello", "docId": "...", "clientId": "...", "lastSeq": 42 }
{ "t": "op", "opId": "...", "baseSeq": 42, "op": { "type": "node.upsert", "...": "..." } }
{ "t": "presence", "cursor": { "x": 10, "y": 20 }, "selection": ["o-1"] }
{ "t": "ping" }
```

### Server -> client

```json
{ "t": "welcome", "seq": 42, "doc": { "...": "..." }, "role": "editor" }
{ "t": "op", "seq": 43, "clientId": "...", "op": { "...": "..." } }
{ "t": "ack", "opId": "...", "seq": 43 }
{ "t": "presence", "users": [{ "clientId": "...", "name": "...", "cursor": {} }] }
{ "t": "error", "code": "stale_revision", "message": "..." }
{ "t": "pong" }
```

Rules:

- The DO assigns the authoritative `seq`.
- `opId` is client-generated and kept for idempotent retries.
- A reconnect sends `lastSeq`; if it is in the retained op log, replay from there.
  Otherwise send a full `welcome` snapshot.
- Presence is memory-only, throttled to 20-30 Hz per client, and never stored.
- Reject messages over a size cap and apply a per-socket rate limit.

## 5. Operations and conflict policy

Object-level last-write-wins for v1:

```text
node.upsert    { id, object, size, position, rev }
node.delete    { id }
connector.upsert { id, connector, rev }
connector.delete { id }
order.set      { order }
title.set      { title }
asset.add      { id, r2Key, mime, width, height, bytes }
```

- Client sends `rev` of the object it edited. If `rev` is stale, the DO returns
  the current row. The client can retry with a server merge or show a conflict.
- For v1, a stale write replaces the whole object. This is predictable and simple,
  but not safe for simultaneous text editing.
- Text and code blocks need a later CRDT or a per-object edit lock. Do not claim
  conflict-free co-editing before that.
- Coalesce drags: while moving, send no ops. On drop, send one `node.upsert`.
- Coalesce text edits: debounce 250-400ms, flush on blur and `visibilitychange`.

## 6. Client changes

Add a sync layer under `packages/board`, keeping the board primitive unaware of
transport:

```text
packages/board/src/board/sync.ts
  loadDocument(id)
  connectDocument(id)
  queueOperation(op)
  applyRemoteOperation(op)
  subscribePresence()
```

Recommended behavior:

1. Render from the local cache immediately.
2. Fetch the authoritative snapshot in parallel.
3. Replace only if the server version is newer and the local queue is empty.
4. Keep an outbox in IndexedDB (or localStorage for v0) for offline edits.
5. Reconnect with exponential backoff and replay unacked ops by `opId`.
6. Keep `localStorage` as an offline cache, not the source of truth.
7. Add a visible connection state: saved / syncing / offline / conflict.

Do not rewrite the whole board reducer. Add an adapter that converts board changes
into ops:

- object move/resize -> one node op on release
- text commit -> one node op
- connector style/label -> one connector op
- reorder -> one order op
- color/align -> node op

## 7. Images and R2

Current image objects store base64 data URLs inside `object.html`. Fix this before
shipping sync.

- Upload image through `POST /api/docs/:id/assets`.
- Worker validates MIME and size, stores in R2 at
  `docs/{docId}/{assetId}`.
- Rewrite the image HTML to a stable URL: `/api/assets/{assetId}`.
- Serve through the Worker with long cache headers and an access check.
- Extend HTML sanitization to permit same-origin asset URLs, not just data URLs.
- Keep width/height in the `assets` table.
- Limits: for example 10MiB per image, 100MiB per document.
- Export already captures rendered images; same-origin asset URLs work with
  `html-to-image`.

Migration: when an old local board is imported, walk its object HTML, upload each
data URL to R2, replace `src`, then store the new document. Keep a rollback copy
of the original JSON.

## 8. Auth and sharing

Options, in order of speed:

1. **Cloudflare Access** for an internal/private beta. Lowest effort, but awkward
   for public share links.
2. First-party auth with a hosted provider (Clerk, Auth0, Better Auth) and a
   signed session. Best if public accounts and sharing are near-term.
3. Passkeys/email magic links later.

Every `/api` and `/ws` request must resolve:

- `userId` (or anonymous share-link identity)
- `docId`
- `role`

WS origin checks are mandatory. Share links store only a hash of the token and
support expiry and revocation.

## 9. Hono routing and the typed client

Use Hono for the Worker HTTP surface and `@hono/zod-validator` for every
request body/query/param that can be validated.

```text
packages/protocol   Zod schemas + op/DTO types
packages/api        Hono app, middleware, DocDO, type AppType
packages/app        hc<AppType> HTTP client + native WebSocket sync
packages/board      backend-agnostic board UI via an IBoardSync interface
```

### Server

- `new Hono<{ Bindings: Env }>()`
- route modules composed with `app.route(...)`; export `type AppType = typeof app`
- `zValidator("json", zNodeOp)` / `zValidator("query", zListQuery)`
- reuse the same Zod schemas for WebSocket op validation, manual
- Hono middleware for auth, membership, CORS/origin checks, and error mapping
- `hono/cloudflare-workers` helpers only where they simplify bindings

### UI/client

- Use `hc<AppType>` from `hono/client` for JSON endpoints: create/list/load,
  metadata, share links.
- Keep the Hono client in `packages/app` or a small `packages/api-client`; do
  **not** put it inside the board primitive.
- The board package receives a transport interface (`load`, `save`, `connect`,
  `queueOp`) so it remains usable without a backend.
- WebSockets use the native `WebSocket` API. Hono’s RPC client only covers HTTP.
- Re-exporting the API type into the UI is a **type-only** import. Vite erases it;
  never import the Hono server implementation, DO classes, or Worker bindings
  into the browser bundle.
- Keep `hono` and `@hono/zod-validator` server-side. `hono/client` is the only
  Hono runtime piece intended for the app.

If direct `import type { AppType } from "@uikit/api"` becomes awkward, add a
small `packages/api-client` whose only public API is `createBoardClient()` and
whose build strips the server type import. Do not duplicate route types by hand.

## 10. Worker and DO API

```text
POST   /api/docs                     create document
GET    /api/docs                     list owned/shared documents
GET    /api/docs/:id                 metadata + bootstrap info
DELETE /api/docs/:id                 soft delete
POST   /api/docs/:id/assets          upload image
GET    /api/assets/:id               serve R2 asset
GET    /api/docs/:id/ws              WebSocket upgrade
POST   /api/docs/:id/share           create share link
DELETE /api/docs/:id/share/:token    revoke
```

The Worker:

- authenticates and authorizes
- validates path/body shapes
- forwards document traffic to `env.DOCS.get(env.DOCS.idFromName(docId))`
- serves static app assets

The DO:

- initializes SQLite schema in `blockConcurrencyWhile`
- accepts WebSockets with the Hibernation API
- validates ops against shared Zod schemas
- writes and broadcasts in one transaction
- schedules compaction/snapshot alarms

## 11. Repository layout

```text
packages/
  app/                 Vite shell; /board/:docId routes
  board/               board UI; sync adapter
  protocol/            shared Zod schemas + op types, no React
  api/                 Hono Worker, DocDO, auth, Wrangler config
  api-client/           optional hc<AppType> wrapper (type-only server import)
```

Move board/schema/sanitize helpers that the Worker needs into `packages/protocol`.
Do not import the React board package from the Worker.

## 12. Deployment and configuration

One Worker serves both the API and the Vite build:

```toml
# packages/worker/wrangler.toml
name = "uikit-board"
main = "src/index.ts"
compatibility_date = "2026-01-01"

[assets]
directory = "../app/dist"
binding = "ASSETS"

[[d1_databases]]
binding = "DB"
database_name = "uikit-board"
database_id = "..."

[[r2_buckets]]
binding = "ASSETS_BUCKET"
bucket_name = "uikit-board-assets"

[[durable_objects.bindings]]
name = "DOCS"
class_name = "DocDO"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["DocDO"]
```

- Keep separate `staging` and `production` environments.
- SPA fallback serves `index.html` for `/board/:docId`; `/api/*` goes to the
  Worker first.
- Add `hono` and `@hono/zod-validator` to the Worker package, and
  `hono/client` usage only in the app/client package.
- Run the DO SQLite schema once inside `blockConcurrencyWhile`.
- Use `wrangler dev` / `@cloudflare/vitest-pool-workers` for local integration.
- Set R2 CORS only for the app origin; do not make the asset bucket public.

## 13. Rollout phases

### Phase 1: Cloud documents, no realtime

- Add D1 schema, R2 bucket, Hono Worker, DocDO skeleton.
- Create/list/load/save whole snapshots over HTTP.
- Auth + owner-only access.
- Client saves to cloud with debounce; keeps local cache.
- Migrate existing local board on first load.
- Success: close/reopen browser and see the same board on another device.

### Phase 2: Live updates

- WebSocket hello/welcome/op/ack.
- Object-level ops and server seq.
- Presence in memory.
- Reconnect + replay from op log.
- Success: two tabs show updates in under a second; one tab offline reconnects
  without losing its queued edits.

### Phase 3: Collaboration and sharing

- Share links and viewer/editor roles.
- Per-object conflict notices for stale revisions.
- Optional text co-editing via Yjs if simultaneously editing the same text becomes
  a real requirement.
- Success: owner and editor can work on different objects concurrently.

### Phase 4: History and limits

- Snapshot history (daily or per N ops), restore flow.
- Asset and document retention/cleanup.
- Export remains client-side PNG/PDF/JSON.

### Phase 5: Hardening

- Rate limits, max object counts, max message sizes.
- Server-side HTML sanitization.
- Metrics: active docs, op latency, reconnect rate, DO storage, R2 bytes.
- Backups: scheduled DO snapshot to R2 plus D1 export.

## 14. Testing

- Shared op/reducer unit tests in `packages/protocol`.
- Worker + DO integration tests with `@cloudflare/vitest-pool-workers`.
- WebSocket tests for:
  - duplicate `opId`
  - stale `rev`
  - reconnect replay
  - unauthorized socket
- Playwright two-browser test for live sync and presence.
- Manual load test with many documents and one hot document.

## 15. Risks and mitigations

| Risk                                   | Mitigation                                       |
| -------------------------------------- | ------------------------------------------------ |
| Base64 images bloat documents          | Move to R2 before realtime                       |
| Full snapshot writes are too expensive | Per-object rows + release-only ops               |
| Concurrent text edits conflict         | LWW in v1; Yjs only when needed                  |
| DO storage grows                       | Snapshot/compact op log; alarms                  |
| D1 and DO permissions diverge          | D1 is source of truth; re-check on reconnect     |
| XSS through rich text                  | Server-side sanitize + shared schema validation  |
| Hot document overwhelms one DO         | Per-doc isolation; rate limits; small broadcasts |
| Lost offline edits                     | Outbox with op ids + replay                      |

## 16. Decisions needed before implementation

1. Is v1 **single-user cloud save** or **multi-user editing**? The plan supports
   both, but phase ordering changes.
2. Auth: Cloudflare Access for private beta, or a public account provider?
3. Share links: public view-only first, or editor invites too?
4. Image limits and retention.
5. Is version history required in v1?

## 17. Recommendation

Start with Phase 1 and Phase 2, but make the asset move to R2 part of Phase 1.
Ship a Durable Object per document with SQLite rows, a D1 document index, R2
images, and object-level LWW. This gives a solid cloud board without committing to
CRDT complexity. Add Yjs only when simultaneous text editing is an actual user
requirement, not preemptively.
