# Shell architecture

Read [README.md](README.md) first. This document is the shared architecture
contract for both packages; detailed frontend and backend designs live in
[frontend.md](frontend.md) and [backend.md](backend.md).

## 1. System shape

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ packages/shell-ui  (React 19 + ui-sdk + plain CSS + isolated Vite dev host)  │
│                                                                              │
│  ShellApp / shell.ts     ui-sdk primitive composition                        │
│  model/                  UI/domain view types + contracts from shell-api     │
│  engine/                 pure .ts selectors, inbox derivation, optimistic    │
│                          message/reconciliation, permissions, menus         │
│  render/                 workspace/sidebar/thread/context slots              │
│  ui/                     sidebar, inbox, CoS, Library stub, thread timeline, │
│                          composer, context overlay, invite dialog           │
│  messages/               rich message part renderers                         │
│  transport/              HTTP + WebSocket clients + fixture/local transport  │
│  styles/                 plain CSS, mobile/viewport/PWA-ready tokens         │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │ browser-safe @uikit/shell-api/contracts only
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ packages/shell-api  (Cloudflare Worker + D1/R2 + Durable Objects + pi-durable)│
│                                                                              │
│  app.ts / index.ts       Hono Worker entry + routes                          │
│  contracts/              pure TS/Zod wire/event/message/tenancy schemas       │
│  auth/                   isolated sessions/users + authz middleware           │
│  tenancy/                accounts, memberships, workspaces, invites           │
│  workspace/              WorkspaceDO live hub                                │
│  thread/                 ThreadAgent DO, event log, pi-durable runs, sockets  │
│  cos/                    principal-only CoS agent/tools/approvals             │
│  resources/              deferred Library/resource contracts/registry stubs  │
│  computers/              ComputerDO + Fly Sprites gateway (later)             │
│  migrations/             D1 schema                                            │
│  wrangler.jsonc          isolated Worker/DB/R2/DOs                           │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │
             ┌──────────────────┼───────────────────┬──────────────────┐
             ▼                  ▼                   ▼                  ▼
          D1 core            R2 assets          DO SQLite         Fly Sprites
    identity/tenancy/      workspace-prefixed   room logs/runs/   computer
    index/summaries        files/uploads       pi-durable state  isolation
```

## 2. Decisions and rationale

### 2.1 Isolated packages

- **`@uikit/shell-ui`**: product UI + pure UI/domain engine; exports TS source
  directly like `@uikit/board`; owns a standalone Vite dev harness
  (`vite.config.ts` + `index.html`), so no third app package is needed.
- **`@uikit/shell-api`**: standalone Cloudflare Worker + DOs + D1/R2 + Fly
  Sprites integration. Owns auth, tenancy, loops, durable agent runtime, and
  browser-safe contracts exported at `@uikit/shell-api/contracts`.
- **`@uikit/connect`**: isolated provider-connector library (`packages/connect`)
  owning non-restricted OAuth scopes/helpers, token sealing, Google API clients,
  and tool definitions consumed by `shell-api`; it has no Cloudflare or UI
  imports and can be reused by other backend packages.
- All packages are isolated from existing Jam packages from day one. Do not
  import `packages/board`, `packages/app`, `packages/api`, or
  `packages/api-client`.

### 2.2 Tenancy: principal vs member

- One **Account** has exactly one **principal** (`accounts.principal_user_id`
  and single `role='principal'` row in `account_members`).
- **Members** are invited teammates (`account_members.role='member'`) for seat
  accounting and identity. Membership relation tables have a `role` column for
  future extension.
- **Workspace access is principal-only at account level.** Members do not get
  workspace-wide access, CoS, or Library. They only access individual threads
  where `thread_members` grants access, and only resources explicitly linked
  into those threads.
- Inviting a member is **thread-scoped**: accept invite → `account_members`
  (role `member` if new to account) + `thread_members` for that specific
  thread. Future roles (admin/editor/viewer) can extend `role` columns without
  reshaping membership tables.
- CoS is **unidirectional and principal-only**: the principal uses CoS to
  orchestrate their inbox/threads/projects/resources. No team CoS, and members
  cannot access CoS threads or endpoints.

Access matrix:

| Capability                             | Principal                   | Member                            |
| -------------------------------------- | --------------------------- | --------------------------------- |
| Account settings (workspace-scoped)    | yes                         | no                                |
| Account switcher (UI workspaces)       | all accessible accounts     | accounts with shared threads only |
| CoS                                    | yes                         | **never**                         |
| Library / resource catalog             | yes                         | **never**                         |
| Inbox                                  | all threads they can access | threads shared with them only     |
| Projects/thread creation & deletion    | yes                         | no                                |
| Thread invite / resource linking       | yes                         | no                                |
| Shared thread messages (non-read-only) | yes                         | yes                               |
| Shared thread resources                | yes                         | only explicitly linked resources  |
| Read-only threads                      | view-only                   | view-only                         |

### 2.3 CoS

- Principal-only pinned system thread (`kind: "cos"`), initially one per
  principal per workspace (easy to promote to account-wide later).
- Same message/run UI and ThreadAgent/pi-durable infrastructure as normal
  threads, plus internal principal-scoped orchestration tools: read/search
  Inbox, create/move projects and threads, summarize threads, inspect/link
  Library resources (later), manage workspace structures.
- Destructive actions require approval cards; all orchestration actions are
  audited.
- Member API/WS endpoints reject CoS routes with 403; member UI hides CoS.

### 2.4 Read-only threads

- Read-only imported/external conversations (e.g. WhatsApp agent exports) are
  visible and followable but **never mutable** by participants or agents: no
  composer, invites, context edits, or model runs.
- Server enforces at both Worker and ThreadAgent boundaries; only trusted
  internal import jobs can append messages.
- They can still be linked/referenced as context in other accessible threads.

### 2.5 Library/resources deferred

- Library remains a principal-only sidebar destination/stub for now.
- Build `resources`/`thread_resource_links` contracts and tables, but defer
  rich resource implementations (sites, skills, connectors, jam boards,
  designs, files, mailboxes, vaults/secrets, computers managers).
- Jam boards later arrive through a `ResourceAdapter` boundary; no direct board
  dependency in this phase.

### 2.6 Frontend component strategy

Research conclusions:

- **ui-sdk** (`@ui-sdk/core`, `@ui-sdk/react`): primary behavior/accessibility
  layer, slots, focus/menu/dialog behavior; `shell-ui` gets a `shell.ts`
  primitive like `board.ts`.
- **shadcn/ui**: reference/copy-in components using Radix + Tailwind. Not chosen
  as behavior layer here to avoid duplicating ui-sdk and diverging from repo's
  plain-CSS structure.
- **AI Elements** (Vercel): copy-in chat components built on shadcn/ui. Use as
  design/source reference for message/timeline/prompt/reasoning/tool/artifact
  UI; port presentational patterns into plain CSS + ui-sdk parts.
- **AI SDK** (`ai`, `@ai-sdk/react`) / `@cloudflare/ai-chat` (`AIChatAgent`,
  `useAgentChat`): good references for streaming/resumable chat, but not core
  runtime: backend already uses `agents` + `pi-durable` + `pi-ai`, and our room
  is a multiplayer shared event log rather than single-request chat.
- **Chat SDK** (`chat`, Vercel): omnichannel bot/state adapters for platforms
  like Slack/Teams, not UI or web room transport; later useful for WhatsApp/
  read-only imports/connectors.
- **Transport**: custom shell HTTP + WebSocket protocol with typed Zod
  contracts, ordered `seq` events, optimistic `clientMutationId`, replay after
  disconnect, presence, and shared run events.

References: [Cloudflare Chat agents](https://developers.cloudflare.com/agents/agent-class/communication-channels/chat/chat-agents/),
[AI Elements](https://elements.ai-sdk.dev/docs/usage),
[Vercel Chat SDK](https://vercel.com/blog/chat-sdk-brings-agents-to-your-users).

### 2.7 Backend strategy

- Worker + Hono + Zod at edge; isolated session auth and tenancy.
- **D1** = relational control plane (users/sessions/accounts/members/workspaces/
  projects/threads/thread_members/invites/resources/computers metadata and
  inbox/thread summaries for listing).
- **R2** = workspace-prefixed assets/uploads.
- **Durable Objects**:
  - `WorkspaceDO` per workspace — live presence/invalidation hub only; no LLM.
  - `ThreadAgent` per thread — authoritative ordered room event log + rich
    messages/runs in DO SQLite; owns `@earendil-works/pi-durable` Harness +
    `agents` Lifecycle/WebSockets/PiHarness; crash-safe runs, tools, approvals,
    resolve/replay; broadcasts live events to all thread participants.
  - `CoSAgent` per principal/workspace — same runtime; principal-only tools and
    approvals.
  - `ComputerDO` per computer resource (later) — Fly Sprite lifecycle, VNC
    tickets, secret injection, audit; workspace-scoped isolation.
- Reuse patterns from existing [`packages/api/src/agent.ts`](../../packages/api/src/agent.ts)
  and [`packages/api/src/sprites.ts`](../../packages/api/src/sprites.ts), but
  copy/adapt inside `shell-api` to keep packages isolated.

### 2.8 PWA

- Deferred; no service worker initially.
- Keep PWA-ready: installable static shell, manifest/icons later, WebSocket
  reconnect with `after=seq`, workspace-scoped caches (clear on logout/switch),
  offline IndexedDB snapshot/outbox design, Web Push hooks for inbox later,
  mobile safe-area/visual-viewport rules.

## 3. Core domain concepts

```text
Account ──1:N── Workspaces ──1:N── Projects ──1:N── Threads
                                                      │
                              ┌───────────────────────┼────────────────────┐
                              ▼                       ▼                    ▼
                         Messages                Runs (pi-durable)   Thread resource links
                              │
                              ▼
                           parts[]:
                     text | markdown | thought | progress | tool_call |
                     tool_result | approval | artifact | resource_card |
                     jam_board_embed (later)
```

- **Threads** are chat rooms with message timeline, rich parts, shared runs,
  collaborators, read-only flag, optional project.
- **Messages** have `id`, `seq` from ThreadAgent, author (user/agent/system/
  imported), `parts[]`, timestamps; serialized with Zod contracts.
- **Runs** are visible to all thread participants; stream
  status/thoughts/progress/tool calls/approval requests/artifacts/final output;
  can be cancelled with permission.
- **Thread event log** is canonical room history; pi-durable conversation/task
  state is model-visible durable runtime state. `messageId`/`submissionId`/
  `runId` link them for replay/resume without duplicates.
- **Inbox** is derived from accessible threads' recent replies (recency order,
  author, thread title, first-line/summary). D1 keeps thread summary columns
  (`last_message_at`, `last_summary`, `last_author_name`) updated by
  ThreadAgent; live invalidation via WorkspaceDO.
- **Resources** are Library entities; members only see resources explicitly
  linked into a thread they can access. Secrets are referenced/never exposed to
  models or clients.

## 4. Global invariants / guardrails

- Never trust client-supplied user/account/workspace/thread role IDs; Worker
  derives identity/access from session and passes verified internal context to
  DOs. DOs re-check read-only/role invariants.
- All data access is scoped by account/workspace (D1 queries, DO IDs derived by
  server IDs, R2 keys `workspaces/{workspaceId}/...`).
- Members never see CoS/Library/account/workspace admin endpoints; UI hiding is
  not sufficient—server returns 403.
- Read-only threads refuse all participant writes and agent runs.
- Secret values never enter prompts, thread messages, browser payloads, logs,
  or model context; inject only server-side into runtimes.
- Source modules ≤300 lines; functions ≤50 lines; complexity ≤8; pure `.ts`
  modules tested; no broad catch-all barrels; stable facades (`shell.ts`,
  `model.ts`, contracts module) only.
- New packages stay isolated from existing Jam packages until explicit
  integration.

## 5. Decision log

| Date       | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-15 | Product scope: multiplayer ChatGPT/Codex-like shell with Inbox, principal-only CoS/Library, thread invites, rich content, future Jam content type                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-15 | Two packages: `packages/shell-ui` + `packages/shell-api`; isolated Vite dev host in `shell-ui`; `shell-api/contracts` for shared browser-safe schemas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-15 | Tenancy: single account principal; members invited to individual threads only; membership tables have extensible `role` column; members no CoS/Library/workspace access                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-15 | Library label chosen; resource implementation deferred; Jam integration deferred behind adapter                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-15 | Read-only threads fully non-interactive but linkable as reference context                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-15 | UI: ui-sdk + plain CSS; AI Elements/shadcn as reference; no AI SDK/Chat SDK/`@cloudflare/ai-chat` core runtime in v1                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-15 | Backend: Worker/Hono/D1/R2/DOs + `agents` + `pi-durable` + Fly Sprites; custom HTTP+WebSocket shell transport                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-15 | PWA deferred, architecture kept PWA-ready with workspace-scoped caching                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-19 | [Onboarding](onboarding-spec.md) renders a private thread from the setup record. A tool-free assistant suggests editable replies and one optional follow-up. The API stores setup records and confirmed profiles by session user and workspace in D1, with 30-day draft expiry and revision checks. Company style guides are constructed from a public website URL by `POST /workspaces/:id/style-guide/from-url` into professional brand guidelines plus a component library, with manual fallback when the site is unavailable; guides live by workspace, are overridden by project DESIGN.md, and feed threads and Studio generation. Members read effective guidance through thread-authorized endpoints. Private profiles enter only the principal's private CoS prompt, never shared prompts or workspace events. |
| 2026-12-20 | Added isolated `packages/connect` (`@uikit/connect`) and the Shell Google Workspace connector using a separate `GOOGLE_CONNECT_*` OAuth client with non-sensitive scopes plus sensitive `gmail.send`: Gmail labels and send, app-created/public calendars, `drive.file` for Drive/Docs/Sheets/Slides, and Meet space settings; Contacts excluded. Connection stored per account in D1 (`google_connections`, `google_app_calendars`, migration 0026) with AES-GCM token sealing, principal-only routes/UI Library → Connectors, and tools/resources exposed to MCP, CoS, and principal ThreadAgent runs. See [google-connect.md](google-connect.md).                                                                                                                                                                    |
| 2026-12-20 | [Company brand setup](onboarding-spec.md#company-style-guide) uses a fresh BRAND_BROWSER session for rendered style evidence. The tool-free model suggests copy and design direction. The principal approves one versioned workspace guide. Project overrides retain priority in Studio.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

| 2026-12-21 | Added the Microsoft 365 connector to `@uikit/connect` and `shell-api` using a separate `MICROSOFT_CONNECT_*` multitenant OAuth app (`common` tenant) with delegated Microsoft Graph scopes `User.Read`, `Mail.ReadWrite`, `Mail.Send`, `Calendars.ReadWrite`, and `Files.ReadWrite`: Outlook mail and drafts, calendars/events with optional Teams links, and OneDrive files/Word `.docx` documents. Connection stored per account in D1 (`microsoft_connections`, migration 0028) with AES-GCM token sealing; principal-only routes, Library → Connectors card, MCP resources, and MCP/CoS/ThreadAgent tools mirror Google. See [microsoft-connect.md](microsoft-connect.md). |
