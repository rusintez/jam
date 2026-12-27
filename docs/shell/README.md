# Shell: multiplayer AI workspace

> Durable design record for the new Codex/ChatGPT-desktop-style web app.
> **Status (2026-12-21): deployed for real at https://breezy.zsx.app (`/` and `/ui/`, Google OAuth callback `/api/auth/callback/google`); Google Workspace connector (`@uikit/connect`, non-restricted scopes with sensitive Gmail send) is live across Library → Connectors, MCP/CoS tools, and principal thread agents, and Microsoft 365 connector (`@uikit/connect`, Microsoft Graph delegated scopes for mail, drafts, calendars, and OneDrive/Word) is live across Library → Connectors, MCP/CoS tools, and principal thread agents. The Google Cloud project `breezy-connect` is published (External/In production) and the Microsoft Entra app `Breezy Connect` is registered (multitenant + personal Microsoft accounts); Worker secrets `GOOGLE_CONNECT_*` and `MICROSOFT_CONNECT_*` are uploaded, remote migrations 0026 and 0028 are applied, and the public privacy policy is at https://privacy.zsx.app/ (separate `breezy-privacy` Worker). Setup in [google-connect.md](google-connect.md) and [microsoft-connect.md](microsoft-connect.md).**
> `packages/shell-ui` + `packages/shell-api` now implement real Google
> sign-in/sign-up, per-user accounts/workspaces with default sandbox + CoS,
> real thread invite links and acceptance, MCP resources/tools over the workspace
> (plus CoS workspace tools that mirror principal actions), D1 tenancy, WorkspaceDO
> invalidation, ThreadAgent on pi-durable `PiHarness` with DeepSeek streaming
> thinking/tool calls, workspace-scoped **sandboxes**, web_search/web_fetch,
> and the Library view. All fixture/mock content and the demo profile switcher
> were removed; the production D1 starts empty and accounts are provisioned on
> first Google sign-in. Agents can inspect/manage projects, threads, inbox,
> teammates, invites, Library resources/sandboxes, and audit history through the
> `/api/mcp` Streamable HTTP MCP server (bearer token created in Library →
> Agent access) and through CoS's workspace tools. `SPRITES_TOKEN`,
> `DEEPSEEK_API_KEY`, Google OAuth credentials, `SESSION_SECRET`, and (for the
> connector) `GOOGLE_CONNECT_CLIENT_ID` / `GOOGLE_CONNECT_CLIENT_SECRET` are
> production Worker secrets.

This directory is the source of truth for the Shell product. Read it in this
order:

| Doc                                          | Covers                                                                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [architecture.md](architecture.md)           | Product model, decisions, package boundaries, access model, shared diagrams, research conclusions                                        |
| [frontend.md](frontend.md)                   | `shell-ui`: ui-sdk primitive/slots, UI surfaces, state, transport client, components, mobile/PWA, testing                                |
| [backend.md](backend.md)                     | `shell-api`: Cloudflare Worker, D1 schema/authz, WorkspaceDO, ThreadAgent/pi-durable, CoSAgent, ComputerDO/Fly Sprites, APIs/WS protocol |
| [plan.md](plan.md)                           | Phased implementation plan, acceptance criteria, guardrails, decision log, compaction handoff checklist                                  |
| [studio-drive-spec.md](studio-drive-spec.md) | Wishlist spec: Studio backport + comments, Drive, Studio 2.0, preview panel/local hosting, plan mode                                     |
| [google-connect.md](google-connect.md)       | Google Workspace connector app setup, non-restricted scope matrix, OAuth/storage security, tools/resources, limitations                  |
| [microsoft-connect.md](microsoft-connect.md) | Microsoft 365 connector app registration, Graph scope matrix, OAuth/storage security, tools/resources, limitations                       |
| [breezy-dev.md](breezy-dev.md)               | Maintainer workflow: breezy-dev sandbox, worktree scaffold/winddown, per-task previews, CI cleanup, CI production deploy/docs/changelog  |

Update these docs whenever a decision or milestone changes; do not rely on chat
history for architecture context.

## Product

Shell is a multiplayer ChatGPT/Codex-like web workspace:

- The **principal** (account owner) has an account switcher, Inbox, CoS,
  Library, projects, and threads.
- The **principal invites teammates (members) to individual threads**. Members
  never get CoS, Library, workspace management, or workspace-wide access. They
  see only the threads they were invited to (plus Inbox entries for those
  threads) and resources explicitly shared into those threads.
- **Threads** are shared rooms with messages from AI and teammates, streaming
  progress/thoughts, tool calls/approvals, and rich content.
- **Jam boards** are planned as a rich content/resource type, attached to a
  thread and collaborative. Integration is deferred and isolated behind a
  resource adapter; do not import `packages/board` into the new packages yet.
- **Inbox** is a Gmail-style derived view of recent replies across all threads
  the user can access, ordered by recency with a first-line/summary snippet.
- **CoS** (Chief of Staff) is a principal-only pinned system thread that
  orchestrates the principal's inbox, threads, projects, and resources.
- **Library** is the normal-person-friendly umbrella for resources (sites,
  skills, connectors, jam boards, designs, files, mailboxes, vaults/secrets,
  computers, future plugins). Resource implementation is deferred.
- **Account switcher** (UI; backed by workspace records) distinguishes the principal's accounts from shared
  contexts; members only see accounts containing threads shared with them. Library **Workspaces** are the runtime sandboxes.
- **PWA** conversion is planned later; architecture must keep offline/cache and
  installability viable, with workspace-scoped cache isolation.

## Locked decisions

1. **Library** is the sidebar label for the resource hub. Resources are
   principal-only; members only get resources explicitly shared into a thread.
2. Isolated packages: **`packages/shell-ui`** (`@uikit/shell-ui`),
   **`packages/shell-api`** (`@uikit/shell-api`), and **`packages/connect`**
   (`@uikit/connect`, provider-connector scope/OAuth/API/tool library consumed
   by `shell-api`). `shell-ui` owns its own isolated Vite dev harness; no third
   app package is required.
3. **Read-only threads** are completely read-only: no composer, invites,
   context edits, or agent mutations. They can still be linked as reference
   context.
4. Permissions start at **thread level**. The account principal and member are
   the initial account roles; membership relation tables include a `role`
   column for future extension (admin/editor/viewer/etc.).
5. Library/resources implementation is **deferred**. Only contracts/stubs now.
6. **CoS is principal-only and unidirectional.** No team CoS. Members are
   invited to individual threads only. CoS is initially workspace-scoped per
   principal.
7. No Jam integration in the first pass; `shell-ui` and `shell-api` stay
   isolated from existing Jam packages and code. (Superseded for the board UI
   only on 2026-12-20: `shell-ui` embeds `@uikit/board`; `shell-api`
   reimplements board storage/authz with its own `BoardDO`, D1 tables and R2
   paths. No Jam Worker, `DocDO`, D1, R2 or bindings are imported or reused.)
8. Frontend stack: **actual ui-sdk React components using the default
   `@ui-sdk/core/web.css` look and feel**. Import `layer.css` first, then
   `web.css`, and keep shell CSS to layout/structural rules using `--ui-*`
   tokens rather than reskinning ui-sdk parts. ThemeProvider drives
   `color-scheme` for light/dark/system so default light-dark tokens follow it;
   Geist variable fonts and `lucide-react` icons are used. No Tailwind/Radix
   behavior layers by default. No AI SDK/Chat SDK/`@cloudflare/ai-chat` core
   runtime in v1.
9. Backend: Cloudflare Worker (Hono, Zod) + D1 + R2 + Durable Objects +
   `agents` helpers + `@earendil-works/pi-durable` + Fly Sprites.
10. PWA conversion is deferred; keep routes, caching, reconnect/resume, and
    workspace isolation PWA-ready.

## Terminology

| Term                 | Meaning                                                                             |
| -------------------- | ----------------------------------------------------------------------------------- |
| **User**             | Global authenticated identity                                                       |
| **Account**          | Billing/ownership boundary with exactly one **principal**                           |
| **Principal**        | Account owner (single user); full access to CoS, Library, workspace management      |
| **Member**           | Invited teammate account membership; only thread-scoped access via `thread_members` |
| **Workspace**        | Container of projects, threads, resources, owned by an account                      |
| **Project**          | Lightweight named grouping shell for threads                                        |
| **Thread**           | Multiplayer conversation room (`kind: "thread"` or `"cos"`)                         |
| **Message**          | Ordered authored content with rich `parts[]`                                        |
| **Run**              | One AI execution in a thread; durable via pi-durable; shared live events            |
| **Resource**         | A Library entity; linked into threads via `thread_resource_links`                   |
| **Library**          | Principal-only resource management surface                                          |
| **CoS**              | Principal-only pinned orchestration thread                                          |
| **Inbox**            | Derived recent-reply feed scoped to accessible threads                              |
| **Read-only thread** | Imported/external conversation; server rejects writes and runs                      |
| **Computer**         | Fly Sprite-backed isolated runtime resource                                         |
| **Thread event log** | Ordered `seq` log in ThreadAgent DO SQLite; room source of truth                    |

## Package boundary (must remain isolated)

```text
packages/shell-ui   React 19 + @ui-sdk/core + @ui-sdk/react + default web.css + layout CSS
      │ imports browser-safe schemas/types only
      ▼
packages/shell-api/contracts   pure TS/Zod (no cloudflare:workers imports)
      ▲
      │
packages/shell-api   Cloudflare Worker + D1/R2 + DOs + pi-durable + Fly Sprites
```

Do **not** import `packages/board`, `packages/app`, `packages/api`, or
`packages/api-client` into `shell-ui`/`shell-api` in the isolated first pass.
Jam integration later goes through explicit adapter boundaries.

## Research conclusions

- **ui-sdk** is the behavior/accessibility/state primitive foundation.
- **AI Elements** (Vercel, shadcn-style copy-in chat components) is a strong
  reference for chat presentation; implement the look by styling actual ui-sdk
  React parts and overriding `--ui-*` tokens rather than adding another runtime.
- **AI SDK `useChat` / Vercel Chat SDK / `@cloudflare/ai-chat`** are not the
  core room transport: our room is a shared ordered event log with multiple
  authors, shared live runs, presence, approvals, and rich content. The repo
  already uses `agents` + `pi-durable` directly in `BoardAgent`; reuse that
  pattern in isolated `shell-api` code.
- **pi-durable** is the durable agent runtime per thread (`Harness`, tasks,
  submissions, crash resume, alarms, signals, subagents, compaction).
- **Fly Sprites** are isolation units for computer resources, controlled only
  by `shell-api`; secrets are injected server-side and never sent to models or
  clients.

## Compaction protocol

When resuming this work after context loss:

1. Read this file and [plan.md](plan.md).
2. Read [architecture.md](architecture.md), then the relevant frontend/backend
   doc for the task.
3. Check `git status` / latest commit and update the **Status** line above or
   the current milestone in `plan.md` when completing work.
4. Do not make unrecorded architecture decisions. Record decisions in
   `architecture.md` (Decision log) and `plan.md` (Status / next step).
5. Keep existing Jam packages green: `bun run verify` must pass for repo changes.
   New packages must keep source modules ≤300 lines, functions ≤50 lines,
   complexity ≤8, and pure `.ts` modules tested.
