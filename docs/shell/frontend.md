# Shell frontend architecture (`packages/shell-ui`)

Read [README.md](README.md) and [architecture.md](architecture.md) first.
Framework and module conventions follow the existing repo: feature folders, deep
modules, source ≤300 lines, functions ≤50 lines, complexity ≤8, pure `.ts`
logic tested, React/ui-sdk `.tsx`, plain CSS, no broad barrels.

## 1. Package role and constraints

- Package name: `@uikit/shell-ui` (workspace package, exports TS source
  directly from `src/index.ts`; no library build).
- Owns an **isolated Vite dev harness** (`vite.config.ts`, `index.html`,
  `src/dev/main.tsx`) so the two-package plan needs no third app package. Later
  the existing app can mount the exported shell entry.
- Must not import `packages/board`, `packages/app`, `packages/api`, or
  `packages/api-client` in this phase.
- Allowed shared dependency: browser-safe `@uikit/shell-api/contracts` types and
  Zod schemas (pure TS; no `cloudflare:workers` imports).
- UI stack: React 19, `@ui-sdk/core` + `@ui-sdk/react` for state/composition
  primitives only; rendered controls are source-owned shadcn Base (`base-nova`,
  Base UI + Tailwind v4) components in `shell-ui`. Theme is the native shadcn
  CSS-variable theme (`:root` + `.dark` in `shell/styles/tailwind-theme.css`);
  shell layout CSS uses those tokens directly. Geist variable fonts
  (`@fontsource-variable/geist`, `geist-mono`) and `lucide-react` icons.
  No `@ui-sdk/core` CSS, Radix, AI SDK, Chat SDK, or `@cloudflare/ai-chat`
  runtime by default.
- AI Elements/shadcn compositions are source-copied into `shell-ui` and
  adapted to Base UI + shell CSS tokens.

## 2. Product surfaces

### 2.1 Desktop layout

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ Account switcher ▾    [thread title / breadcrumb]        invite · account  │
├───────────────────┬─────────────────────────────────────┬───────────────────┤
│ SIDEBAR           │ THREAD MAIN                         │ THREAD CONTEXT    │
│                   │                                     │                   │
│  Inbox      (12)  │  Name                [read-only]    │  Linked resources  │
│  CoS              │  avatars: 🧔🏻 +3   [Invite]         │  (stub for now)   │
│  Library          │                                     │                   │
│  ─────────────    │  ┌───────────────────────────────┐  │  + Link resource  │
│  PROJECTS         │  │ Message timeline              │  │  inspector/permi  │
│  ├─ Launch        │  │ thoughts · progress · tools   │  │                   │
│  │  ├ Thread A    │  │ rich parts · jam embed later  │  │                   │
│  │  └ Thread B    │  └───────────────────────────────┘  │                   │
│  └─ Personal      │                                     │                   │
│     └ Thread C    │  ┌───────────────────────────────┐  │                   │
│                   │  │ Composer · @mentions · files  │  │                   │
│                   │  └───────────────────────────────┘  │                   │
└───────────────────┴─────────────────────────────────────┴───────────────────┘
```

Thread context opens as a right-anchored overlay/dropdown below the topbar
toggle, closed by default and dismissed by outside click, Escape, or Close; the
main column and Studio keep the full width underneath. Mobile: sidebar becomes
a drawer; context keeps the same overlay behavior and Studio becomes a
slide-over/sheet; the composer respects the visual viewport (`--board-vv-*`
pattern adapted for shell) and 16px input font size.

### 2.2 Principal vs member UI

**Principal** (account owner):

- Account switcher lists only accounts where the user is **principal**
  (workspace records) plus account/billing/manage actions. Member workspaces
  are not switchable accounts; they live in the sidebar **Shared with you**
  group.
- Sidebar shows **Inbox**, **CoS**, **Library**, projects, and all workspace
  threads, plus **Shared with you** for member workspaces.
- Can create/rename/archive projects and threads, invite members to a thread,
  link resources into a thread, open CoS/Library.

**Member** (invited teammate):

- Account switcher has no switchable principal accounts and shows the
  member note; no account billing/workspace management.
- Sidebar shows **Inbox**, **Drive**, and the **Shared with you** group listing
  member workspaces with their shared threads nested; **CoS and Library are not
  rendered** and their endpoints return 403.
- Can read shared threads, follow live runs, and post in non-read-only shared
  threads. Cannot create/delete threads/projects, invite, link resources, or
  manage workspace.
- Only sees resources explicitly linked into a shared thread (thread context overlay).

Role/capability gating is both a UI projection and server-enforced. UI hiding
is convenience only.

### 2.3 Sidebar surfaces

- **Account switcher** (top-left): current account name/badge, personal vs
  team/account label, list of accessible workspaces, switch action resets
  route scope `/a/:accountId/...` and destroys old workspace/thread sockets/state;
  manage/account links principal-only. The list and shortcut mapping include
  only workspaces where `role === "principal"` (`engine/accounts.ts`
  `accountSwitcherModel`); member workspaces are excluded and shown in
  **Shared with you** instead. When no principal accounts exist (member-only
  users) the dropdown shows the “You only see accounts with threads shared
  with you” note. Shortcut labels `⌘1`-`⌘9` (Apple) /
  `Ctrl+1`-`Ctrl+9` (other platforms) are shown on the first nine principal
  accounts; the same hotkeys switch accounts unless focus is in editable UI or
  a dialog.
- **Shared with you** (sidebar, below Threads; replaces Threads for a member
  workspace): reveals member workspaces from `me.workspaces` (`role === "member"`)
  as collapsible rows styled like projects, with shared threads nested
  underneath (lock mark, active state). Expanding loads the workspace home via
  `transport.listWorkspace` (or reuses the active `home` for the current member
  workspace); rows never call `selectAccount`. Selecting a shared thread calls
  `api.openSharedThread(threadId)` and opens it in the active account route
  (`/a/:activeAccountId/threads/:threadId`) without switching accounts; the
  topbar shows a **Shared** badge for threads whose workspace differs from the
  active home. Thread-scoped UI capabilities use `capabilitiesForThread`
  (`engine/permissions.ts`), so a principal viewing a shared thread keeps
  member-scoped thread controls (invites, approvals, model edits, resource
  linking). No role labels are rendered on shared rows.
- **Inbox**: derived feed of recent replies across accessible threads,
  Gmail-style:
  - order by recency (`last_message_at` desc)
  - first line/summary snippet from thread summary (`last_summary`)
  - author/avatar + thread name; click opens thread and anchors latest reply
  - live updates via WorkspaceDO invalidation or optimistic insertion; refetch
    from API on reconnect.
  - Not a separate message store.
- **CoS**: pinned principal-only system thread entry; opens the workspace's
  CoS thread (same timeline/composer UI, special tool/approval cards).
- **Library**: principal-only sidebar entry; first pass can show a placeholder
  or minimal resource list shell; resource management deferred.
- **Projects / threads**: projects are lightweight named groups; thread rows
  show name, read-only indicator (icon/badge + title/aria label), active state,
  and a live thread status indicator instead of participant count: spinner when
  Breezy is working, orange dot for pending approval/elicitation, blue dot for
  an unread Breezy reply. Member view uses shared threads only, grouped by
  project if present.
- **Project order:** principals reorder projects by dragging a project row in
  the sidebar — hover stays neutral, press-and-hold (~180ms) or 4px movement
  arms the drag and shows the grabbing cursor, while a quick click still
  expands or collapses the project. Touch and keyboard use **Move up / Move
  down** in the project `...` menu. Order persists through
  `POST /projects/reorder` and is broadcast as a `project.reordered` workspace
  event; non-principals see the server order without drag affordances.
- **Thread actions + full-screen settings:** thread rows expose a hover/focus `...` menu with **Rename** (principal, dialog), **Settings** (`/a/:accountId/threads/:threadId/settings`), and **Archive thread** (principal, confirmation dialog). Thread settings uses the account-settings full-page layout: Overview stats, inline thread rename, Archive thread confirmation, and all thread context sections (usage, participants, workspaces, assets, schedules, style guide, changed files, notes) as cards; breadcrumbs show `Workspace / Project / Thread / Settings` with the thread crumb linking back.
- **Incremental lists:** sidebar project thread groups and Inbox mount an
  initial window (12/16 rows) and reveal one additional row per animation frame
  while an `IntersectionObserver` sentinel is near the viewport; the active
  deep-linked thread is always included.
- **Project icons:** Project dialogs keep 20 popular static Lucide glyphs for a fast default grid plus a searchable **All icons** mode that lazy-loads the complete Lucide icon catalog in a separate chunk; custom persisted glyphs render through a cached lazy icon loader with a Folder fallback. The stored glyph contract accepts kebab-case Lucide names up to 64 chars.
- **Perf HUD:** `PerfStats` mounts mrdoob `stats.js` in the top-right at
  `calc(safe-area-inset-top + 84px)` / `12px` right (80×48, default FPS panel;
  click cycles panels). Hidden by default; Command+K "Toggle FPS counter"
  toggles it, persisted in `localStorage` key `shell-perf-stats` and restored on boot.
- **Command palette (`⌘K` / `Ctrl+K`):** `CommandPalette` is mounted once in
  `ShellLayout` and uses shadcn Base `CommandDialog` for global control:
  navigation, session/account settings, devices/sessions, themes, test push,
  sign out/switch user, account switching/creation, inbox unread management,
  projects (open latest thread, new/edit/delete dialogs), all threads, current
  thread actions, workspaces (new/open detail), async workspace assets (open in
  Studio), and every Library category/resource. Library actions use
  `?category=…&workspace=…&resource=…&new=1` deep-link queries; project and
  session dialogs are triggered through `ui-events.ts` shell events.

- **Sidebar keyboard navigation:** `SidebarKeyboardProvider` applies UI SDK tree/roving-focus guidance across the whole sidebar: account switcher, navigation, Create, projects, shared workspaces, threads, onboarding, and profile trigger share one roving Tab stop. Up/Down/Home/End move visible rows; Right/Left expand/collapse project and shared-workspace branches, enter children, return to parent, or open row details/menus; Enter/Space activate the focused control; Shift+F10/ContextMenu open the focused row's `...` menu; `*` expands all projects; letters jump by label via UI SDK `createTypeahead`/`isTypeaheadKey`/`labelOf`; RTL swaps arrow directions via `isRTL`. Account/profile dropdowns retain native menu arrow/Enter/Space/Escape behavior and restore focus to their triggers.
- **Workspace shell dock (2026-12-20):** Thread context/Thread settings Workspaces `...` menu opens **Shell** for a linked workspace. The bottom dock in `MainColumn` uses `ghostty-web` (Ghostty WASM VT parser + FitAddon + built-in OSC8/URL link providers) with Geist Mono Variable loaded before terminal initialization (system mono fallback), resizable height (clamped 140–720px, persisted in `localStorage` key `shell-terminal-height`), theme-aware dark/light terminal themes, connection status/reconnect banner, and close. It has a shared per-sandbox tab strip (`GET/POST .../shell/tabs`, `DELETE .../shell/tabs/:tabId`) with per-tab close buttons revealed on hover/focus (fixed close-button slot; titles ellipsize), a new-tab button, and active-tab persistence in `localStorage` (`shell-terminal-tab:<workspaceId>:<sandboxId>`). All restored tabs stay connected while the dock is open; closing a tab unmounts its socket/session, and closing the dock closes every terminal socket so Sprites can reach its natural idle suspend. Each tab connects to `GET /api/shell/workspaces/:workspaceId/sandboxes/:sandboxId/shell/ws?tabId=...` with binary frames + JSON resize/exit control frames. Thread members linked to the workspace can open it; workspace destruction remains principal-only. The terminal engine chunk initializes Ghostty WASM asynchronously and is lazy-loaded when the dock opens.
- **PWA mobile zoom guard (2026-12-20):** both Shell HTML entrypoints lock viewport scale at 1.0 (`initial-scale`, `minimum-scale`, `maximum-scale`, `user-scalable=no`, `viewport-fit=cover`) and add `mobile-web-app-capable`. Global CSS uses `touch-action: pan-x pan-y` and `text-size-adjust: 100%`; mobile and coarse-pointer inputs/textareas/selects render at 16px so iOS does not auto-zoom the message composer.
- **Archive instead of delete (2026-12-20):** project, thread, Library resource/skill, Studio artifact, and site exposure actions now archive rows rather than hard-deleting them. Archived items disappear from active sidebar, Inbox, Library, linked-thread context, Drive, Sites, and public site routing; the archive view is intentionally deferred. Only runtime workspaces and account/workspace removal remain destructive. **Archive thread** is available from both the sidebar `...` menu and Thread settings; project dialogs use **Archive project**; resources/skills/artifacts/sites use archive confirmations.

### 2.4 Thread main

- Topbar: breadcrumbs, read-only badge, context toggle. Studio's artifact
  preview toolbar (only when an artifact is loaded; not the thread topbar) has
  the **Share** button. The Share dialog has **Send a link** → **Copy link**
  (artifact deep link) and **Download as** with formats chosen by artifact kind:
  deck → PowerPoint/PDF/HTML; site → HTML; doc → Word/PDF/Markdown; design/board →
  PDF/HTML; file → HTML/PDF/Markdown; other → PDF/HTML. Downloads fetch the
  preview entry with CORS and `?raw=1` (HTML/Markdown), wrap rendered HTML for
  Word, extract text/sections for PDF, or build a PowerPoint from deck slides.
  The context header
  exposes a direct copy-thread-link icon and Close (no title/subtitle/Studio
  icon); participants are added from the Participants section `+` and removed
  from each row's `...` menu.
- Timeline: chronological messages from AI and teammates. Show author,
  avatar, timestamp; streaming/live run block with thoughts, progress, tool
  call cards, approval actions, artifacts; final message content.
- Message part registry:

```text
MessagePart =
  | text
  | markdown
  | thought / reasoning
  | progress / status
  | tool_call / tool_result
  | approval_request
  | artifact { kind: site | deck | doc | design | board | file | other }
  | resource_card { resourceId }
  | jam_board_embed { resourceId }   (future adapter)
```

- Composer: plain text initial; later @mentions, attachments; disabled for
  read-only and for viewers/unauthorized; supports optimistic send with
  `clientMutationId`, cancel while queued/running where allowed, retry failed
  sends.
- Thread scroll behavior: stick to bottom for own sends/live streaming unless
  user scrolled up; show “new messages” jump; do not fight mobile keyboard.

### 2.5 Thread context overlay

- Opens from the topbar toggle as a right-anchored overlay/dropdown below the topbar (closed by default) and can be resized while open; click outside, Escape, or Close dismisses it. The panel sizes to its content, capped at the bottom of the viewport, and scrolls internally when participants/assets overflow. Context row/add dropdowns keep their preferred bottom side and clamp/scroll when space is tight. The minimal header holds a direct copy-thread-link icon and Close.
- **Context usage card:** unlabeled AI Elements Context breakdown of the latest run's token usage (used/total, Progress bar, input/output/reasoning/cache rows, cost/model footer).
- **Participants:** all thread collaborators with avatar and presence status; principal on a writable normal thread gets a `+` in the section header to open `InviteDialog` and a `...` row menu to remove participants (cannot remove the account principal).
- **Workspaces:** linked workspace runtimes with role/status; principal gets a `+` menu in the header to link an available workspace or create one via `NewSandboxDialog`, and a `...` row menu to remove a linked workspace.
- **Assets:** automatic aggregate of Drive artifacts created in this thread (sites, decks, docs, designs, boards, files; clicking opens Studio), live exposed sites, and linked non-workspace Library resources. No manual `+` — assets are created or referenced by chatting with Breezy / Drive flows.
- **Schedules:** shown when the thread has schedules; rows support cancel for creator or principal and refresh.
- **Changed files:** File Tree of files changed by runs, with preview/download/copy for principal readers.
- Member sees only shared context and no management controls; read-only/member notes explain restrictions.

### 2.6 Invite flows

- Principal invite dialog: email and role note; creates thread-scoped invite
  (no seat limit for now). On accept, server adds/uses account member
  (role `member`) + thread membership.
- Later share links can wrap the same invite token model.
- UI shows pending/expired/accepted states; invite failures inline.

## 3. ui-sdk primitive and state architecture

`packages/shell-ui/src/shell/shell.ts` composes the shell primitive from slots
and stable facades; architecture mirrors `packages/board` but isolated.

```text
shell/
  shell.ts                 primitive composition + api wiring (small facade)
  model/                   view/domain models: sidebar, thread, run, parts
  engine/                  pure .ts modules, tested:
    session.ts             current user/account/principal flag/capabilities
    workspaces.ts          workspace switching/route scope/capability gates
    inbox.ts               derive/sort/filter inbox rows
    threads.ts             group by project, shared-only filtering, icons
    messages.ts            optimistic send/reconcile/dedupe, ordering
    runs.ts                live run event folding/status projection
    permissions.ts         principal/member thread capability checks
    resource-links.ts      context link view state (stub)
    transport-protocol.ts  client frame handling/reconnect cursor
  render/                  ui-sdk slots
    workspace-slot.ts      layout, chosen workspace, sidebar/context state
    thread-slot.ts         active thread, snapshot, replay cursor, composer
    workspace-events-slot.ts presence/inbox/sidebar invalidations
  ui/
    shell-layout.tsx       frame/grid/sidebar/main/context composition
    sidebar/               account switcher, inbox, nav, projects/threads
    thread/                header, timeline, run blocks, composer
    context/               linked resources, link picker, inspector stub
    overlays/              invite, workspace menu, command/search later
    library/               placeholder (principal-only)
  messages/                part renderers + registry
  transport/
    http.ts                ShellHttpClient
    socket.ts              reconnect/resume/subscription client
    fixture.ts             local fixture transport for shell-ui dev/tests
    types.ts               ITransport interface
  styles/                  layout/mobile CSS using --ui-* tokens (imports web.css)
  dev/                     isolated Vite entry
```

### 3.1 State model

Use explicit view/state slices projected by pure engine helpers; avoid one giant
monolith state. Suggested state shape:

```text
Session:
  user, account, isPrincipal, accessibleWorkspaces[], capabilities

Workspace UI:
  currentWorkspaceId, workspaceList, projects[], threadSummaries[],
  inboxRows[], connectionStatus

Thread UI:
  activeThreadId, snapshot { seq, thread, messages[], runs[], links[], presence },
  composerText, pendingMutations[], liveEvents cursor, scrollMode

Overlays:
  inviteOpen, contextOpen, workspaceMenuOpen, ...
```

- Pure `.ts` modules own derivations (inbox sort, project grouping, run folding,
  optimistic reconciliation, permissions) and are unit-tested.
- React/ui-sdk slots own layout/rendering and call `IShellApi` actions.
- Transient UI state can stay component-local, while shared selection/menu
  state follows board patterns (reset on selection/workspace change, dismiss on
  outside/Escape/window blur).
- Switching workspace or logout clears all workspace/thread state, pending
  optimistic mutations, transport subscriptions, and PWA caches.

### 3.2 Transport interface (frontend)

```ts
type ITransport = {
  getMe(): Promise<IMeResponse>;
  listWorkspace(workspaceId: string): Promise<IWorkspaceShellData>; // inbox/projects/threads
  getThreadSnapshot(threadId: string, after?: number): Promise<IThreadSnapshot>;
  createThread?(input: ICreateThreadInput): Promise<IThreadSummary>;
  updateThread?(
    threadId: string,
    patch: IUpdateThreadInput,
  ): Promise<IThreadSummary>;
  sendMessage(
    threadId: string,
    input: ISendMessageInput,
  ): Promise<ISendMessageResult>;
  inviteToThread?(input: IInviteInput): Promise<IInviteResult>;
  subscribeWorkspace(
    workspaceId: string,
    onEvent: (event: IWorkspaceEvent) => void,
  ): () => void;
  subscribeThread(
    threadId: string,
    after: number,
    onEvent: (event: IThreadEvent) => void,
  ): () => void;
  cancelRun?(threadId: string, runId: string): Promise<void>;
  resolveApproval?(
    threadId: string,
    approvalId: string,
    decision: IApprovalDecision,
  ): Promise<void>;
};
```

First pass: **fixture transport** supplies deterministic local data and live
simulated run events so `shell-ui` is browsable without backend. HTTP/socket
transport implements the same interface later against `shell-api`.

Message send contract:

```text
sendMessage -> { clientMutationId, messageId, seq } (accepted)
WebSocket -> message.created / run.* events; reconcile optimistic message by
             clientMutationId/messageId; ignore duplicates; reconnect with
             last applied seq.
```

### 3.3 Events and reconciliation invariants

- All server events carry `seq` per thread; apply in seq order, dedupe.
- Optimistic message appears immediately with `clientMutationId`; server
  authoritative message replaces it idempotently on reconcile.
- On reconnect, resubscribe with `after=lastSeq`; snapshot fills gaps; never
  lose or duplicate messages.
- Workspace events are invalidations/updates; refetch D1-backed lists on
  reconnect.
- Live run folding is pure (`runs.ts`) so tests cover start/progress/thought/
  tool/approval/artifact/completed/error/abort transitions.
- Read-only/member/principal capability checks filter/hide UI actions; server
  remains authority.

## 4. Component research / reuse mapping

| Need                       | Approach                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Chat timeline/conversation | AI Elements-style `Conversation`, `Message`, `Response` structures adapted to our CSS/ui-sdk parts                           |
| Prompt input               | AI Elements-style `PromptInput` layout + ui-sdk behavior, visual viewport/mobile rules                                       |
| Reasoning / progress       | Collapsible thought/progress blocks with streaming state; ui-sdk disclosure behavior if interactive                          |
| Tool calls / approvals     | Structured tool cards + approve/deny actions; ui-sdk buttons/dialog patterns                                                 |
| Markdown/code              | Simple markdown renderer + code highlighting (defer rich markdown/code to message-part renderer; avoid premature heavy deps) |
| Attachments/files          | File cards/chips; resource-card/artifact placeholder; upload HTTP later                                                      |
| Dialogs/menus/popovers     | ui-sdk primitives + repo-style outside/Escape/blur dismissal and viewport clamping                                           |
| Icons                      | Shared SVG icon module (single cohesive icon file/module like board)                                                         |

Avoid importing Tailwind/Radix/AI Elements as runtime dependencies unless a
future explicit decision changes the styling stack.

## 5. Mobile and PWA readiness

- Follow repo mobile guidance (`docs/mobile.md`): 36px+ touch targets, 16px
  inputs, pointer events not mouse-only, safe areas, visual viewport variables.
- Sidebar: `position: fixed` overlay drawer on small screens with backdrop;
  thread context overlay/dropdown; Studio slide-over on small screens; thread
  composer stays above keyboard; menu/popover dismissal rules.
- PWA (deferred): `manifest.webmanifest`, icons, theme color, service worker
  asset shell cache, IndexedDB snapshot/outbox keyed by workspace/user, clear on
  logout/switch, Web Push later for inbox/replies. Do not add service worker
  until contracts/API stabilize.

## 6. Folder layout and conventions

```text
packages/shell-ui/
  package.json               @uikit/shell-ui, dev/typecheck/test/format scripts
  vite.config.ts             isolated dev host; proxy /api → shell-api 8788
  index.html
  tsconfig.json
  src/
    index.ts                 stable export (ShellApp / types)
    shell.tsx / ShellApp.tsx composition only
    shell/
      model/ engine/ render/ ui/ messages/ transport/ styles/
    dev/                     local dev entry + fixture transport wiring
  tests/                     pure engine + component/slot tests
```

- Pure `.ts` engine modules get unit tests (`node:assert/strict`) from the
  start; avoid coverage gaps in new packages.
- React components in `.tsx`, one primary component/file unless cohesive local
  subcomponents stay small; no new lint overrides.
- No broad catch-all barrels; stable facades only.
- CSS: plain CSS tokens/classes scoped under `.shell-root` plus `--ui-*` token
  overrides to avoid clashing
  with Jam if mounted later.

## 7. Frontend implementation sequence (see plan.md)

1. Shell primitive skeleton + fixture transport + shell layout (principal and
   member views), account switcher/sidebar/thread/context placeholders.
2. Inbox/thread grouping/read-only/avatar overflow + pure engine tests.
3. Thread timeline + message part renderers + mock streaming run + composer
   optimistic send.
4. Real HTTP/WebSocket transport client + reconnect/replay + D1/ThreadAgent
   integration.
5. Invite dialog + member view + CoS thread entry + context resource-link stub.
6. Mobile drawer/sheets + viewport/keyboard polish.
7. PWA layer later.

## Sandbox context and streaming (2026-12-16)

- The sidebar exposes **New thread** for workspace principals. In addition to the
  Threads section `+` menu, each project's `...` menu exposes **New thread**,
  opening `NewThreadDialog` with that project preselected. The dialog uses
  ui-sdk Dialog/Field/Input/Select/Checkbox; the default workspace sandbox is
  preselected and other workspace sandboxes can be included or removed.
- The right thread context sidebar renders sandbox links (kind `sandbox`) with
  `Default workspace sandbox` / `Workspace sandbox` role labels and normalized
  status pills (`Idle`, `Ready`, `Starting`, `Unavailable`); vendor names never
  appear in UI copy.
- Thread messages stream live assistant parts: `thought` (Collapsible, open
  while streaming), `tool` cards (running/done/error with JSON input and
  output), and markdown text. Thinking and tool cards persist in the final
  transcript message after the run completes; run cards show progress,
  cancellation, and status.

### Sandbox spin-off and Library (2026-12-16)

- `ContextSandboxActions` in the right context sidebar lists workspace
  sandboxes not yet linked to the thread (`Link`), and a `New sandbox` action
  opens the shared `NewSandboxDialog`; creating from thread context provisions
  the sandbox and links it to the active thread, then refreshes home + snapshot.
- `LibraryView` replaces the placeholder for principals: it lists workspace
  sandboxes (`Default workspace sandbox` / `Workspace sandbox`, status labels)
  and workspace resources (`home.resources`), with a `New sandbox` action.
  Members still have no Library nav or access.
- Shared UI copy uses **sandbox** only; provider terminology stays internal.

### Web tools (2026-12-16)

- `web_search` renders as `Search the web` and `web_fetch` as `Fetch web page`
  in tool cards; streamed input/output follows the same message-part flow as
  sandbox tools.

### Markdown and tool-card layout hardening (2026-12-16)

- `MarkdownText` now parses inline bold, code, and safe http(s) markdown links
  (including inside bold) without duplicate URLs; bullets use a positioned
  marker with an inline body instead of flex columns, so wrapped markdown stays
  normal prose.
- Tool cards wrap input/output text with `overflow-wrap: anywhere`, bounded
  scrollable output (`max-height` 220px desktop / 180px under 820px), and
  `min-width: 0` across message/timeline containers.
- Verified thread, sidebar drawer, context drawer, new-thread dialog, Library,
  and Inbox at 390px and 320px widths with no horizontal overflow.

## Real auth and invites (2026-12-16)

- All fixture transport/preview/demo-profile code was removed. `ShellApp` boots
  against the real HTTP/WebSocket transport; a 401 from `/api/shell/me` puts it
  into the signed-out state and renders `AuthScreen` (Google button in
  production; dev-only local login button outside production). Sidebar profile
  menu now has theme choices + Sign out; no mock account switcher.
- Invite dialog creates a real invite and shows a copyable link (`acceptUrl`).
  `/invite/:token` renders `InviteAccept`: public preview, Google (or local dev)
  sign-in with `next=/invite/:token`, email-match check, accept action, and
  `Open thread` deep link (`/?workspace=...&thread=...`).
- Thread links support deep-link bootstrap via `?workspace=&thread=`; sign-out
  clears shell state and returns to `AuthScreen`.

## MCP agent access (2026-12-16)

- Library (principal-only) now has an **Agent access (MCP)** section: create
  access tokens, copy the `/api/mcp` URL and one-time bearer token, inspect
  created/last-used metadata, and revoke tokens. Transport methods
  `listMcpTokens`, `createMcpToken`, and `revokeMcpToken` live in
  `IShellTransport`.
- `thread.deleted` workspace events remove the thread and its inbox row from
  the home reducer.

## Attachments, PWA, and notifications (2026-12-16)

- Composer has an attach-file button + hidden file input; uploads go to
  `POST /api/shell/threads/:id/files` (15 MB limit) and appear as a user message
  with a `file` part. MessageParts renders file cards (image previews, size,
  download link to `/api/shell/files/:id`).
- PWA metadata is linked from both HTML entrypoints; `sw.js` is registered from
  `main.tsx` and provides offline shell caching + push/notificationclick
  deep-links. Push notification titles and bodies are converted to plain text
  both server-side and in the service worker before `showNotification`.
- Profile menu has a Notifications group (enable / turn off / send test) backed
  by `usePushNotifications` (service worker, permission, PushManager, VAPID key,
  backend subscription sync). Errors surface through the shell error toast.
- The thinking/run stack was fixed by showing one active RunCard
  (`activeRuns(...).slice(-1)`) while backend run reconciliation clears stale
  runs after restarts/evictions.

## Library workspaces + detail view (2026-12-16)

- Library landing is now a **category tile grid** ("All resources"): Workspaces, Teammates, Schedules (Soon), Skills, Connectors, Files, Sites, Designs, Boards, Mailboxes, Vaults & secrets, Other — each with a live count. Clicking a tile opens that category view with a back link; Workspaces category reuses the workspace tile grid + `...` menus + dashed **+ New workspace** tile; Teammates category shows real workspace team members + pending invites via `GET /api/shell/workspaces/:id/team`; resource categories filter `home.resources` by kind; Schedules shows a coming-soon empty state. MCP Agent access remains below the grid on the Library root.
- Clicking a tile opens `WorkspaceDetail`: back to Library, `...` actions, and compact tabs **Desktop / Files / Stats**. Desktop embeds KasmVNC (auto-provisions, polls, log/retry, signed session iframe); Files shows the `/workspace` tree with an icon-only refresh button; Stats holds utilization cards (CPU/memory/disk/status) plus Open ports & services table (service/process, hostname, port, path, status, external link).
- UI naming standardised to **workspace(s)** across Library, thread context, new thread/workspace dialogs, status/tool labels; internal `sandbox*` APIs/types unchanged.
- Desktop iframe uses oxlint file-level suppression for the sandbox warning because KasmVNC requires both `allow-scripts` and `allow-same-origin`.

## Schedules UI (2026-12-16)

- Library **Schedules** category tile is live (no longer “Soon”); count comes from workspace schedule fan-out (`GET /workspaces/:id/schedules`).
- Schedules category view lists each schedule with title, prompt preview, target thread (or Chief of Staff), recurrence label, IANA timezone, next run local time, and a Cancel button that refreshes the list.
- Creation is conversational via the agent `schedule_create` tool in a thread/CoS; empty state explains this. Library root schedule tile count refreshes when opening the Schedules category and after cancelling a schedule.
- **Thread context → Schedules** section (member-visible, scoped to current thread): count, icon-only refresh, rows with title/prompt/recurrence/timezone/next run, cancel for creator or principal; refreshes on new thread messages and manual refresh.
- Scheduled prompts render as a distinct **Scheduled** message card (CalendarClock glyph, dashed card, Scheduled pill) instead of a generic System message.

## Library skills management (2026-12-16)

- Library **Skills** category now has live count from `/workspaces/:id/skills`, a grid of skill cards (name, description, instructions preview), and a dashed **+ New skill** tile.
- Skill dialog creates/edits `name`, `description`, `instructions` (ui-sdk Input/Textarea); existing skills show Delete with inline confirm; saves/deletes refresh the list and Library tile count.

## Skills built-ins + linking UI (2026-12-16)

- Skills category now shows custom workspace skills plus 27 AI Hero built-ins with a `Built-in` pill; built-ins open a read-only dialog (disabled fields, `Built-in · AI Hero · MIT`, Close only). Custom skills remain editable/deletable.
- Thread context **Linked resources** section now supports linking/unlinking: principal gets an enabled **Link resource** button opening a dialog of unlinked workspace resources (custom skills etc.); linked rows get an icon-only unlink button; after link/unlink the snapshot refreshes. Built-ins are available to every thread automatically and don't need linking.
- Creating/editing/deleting a skill also refreshes the workspace home so newly created custom skills appear in the Link resource dialog immediately.

## CoS composer wording (2026-12-16)

- CoS composer placeholder now reads “Ask your Chief of Staff to delegate, organize, or brief you…”.

## Mobile PWA safe-area regression fix (2026-12-16)

- iOS standalone PWA (`viewport-fit=cover` + black-translucent status bar) puts the layout viewport under the status bar/notch. Added safe-area insets so the topbar content and sidebar toggle sit below the status bar instead of being clipped/untappable:
  - `.shell-topbar` height/padding include `env(safe-area-inset-top)` (desktop 52px + inset; mobile 50px + inset).
  - `.shell-root` uses `height: 100vh` fallback + `100dvh` and horizontal safe-area padding; sidebar/context include top/bottom (and mobile left/right) safe-area insets.
  - Composer already respected bottom inset.
- Bumped PWA service-worker cache from `shell-pwa-v1` to `shell-pwa-v2` so installed PWAs drop stale cached HTML/assets on update.
- Verified mobile 414×896 layout: topbar 50px at top with menu toggle clickable, sidebar opens (translateX 0) and backdrop shows.

## Drive + Studio foundation (2026-12-16)

- New sidebar **Drive** nav item for principals and members (API scopes member view to shared threads). `DriveView`: search, kind filters (All/Sites/Decks/Docs/Designs/Boards/Files/Other), artifact cards with source thread, creator, version count, comment counts, external preview link; clicking a card opens the thread and Studio panel for that artifact. Artifact kind is `site` (website/landing page/web app), `deck` (slides/presentation), `doc` (document/brief/report/spec), `design` (visual design/mockup/prototype), `board` (mood board), `file`, or `other`; `publish_artifact` accepts `kind` explicitly and falls back to title/path/HTML classification.
- **Studio panel** (right-side; fixed overlay ≤1080px): unified 52px topbar matching the thread topbar with a left artifact selector dropdown (kind icon, title, chevron) and a right-aligned dropdown group (version `vX`, device, comment actions, open external), each matching the same compact tool trigger style; artifact/board rectangular folder tabs carry per-tab close buttons (no panel-header close button); closing the last tab closes Studio. Jam boards render without the redundant per-board Studio header; the board title is hidden from the embedded board chrome and renamed inline from the Studio tab (double-click or F2, PATCH `renameBoard`, board list refresh); their copy-link action lives in the board's bottom toolbar. Sandboxed iframe of the isolated preview URL; new artifact versions and version selection hot-reload the current iframe in place via `shell-preview:reload` (no iframe remount), preserving scroll/anchor position and Studio state such as comments/device/drafts; a failed hot reload falls back to a same-iframe navigation with sessionStorage scroll restore.
- **Viewport comments:** comment mode overlays the preview; clicking places an `{x,y}` percent anchor and opens the composer; pins render on the preview; comment list supports replies, resolve/reopen (author or principal), and updates via `artifact.comments`.
- **Jam board comments:** embedded Jam boards reuse the Studio native comments modal/list through a comment view-model adapter over `board_comment_threads`/`board_comment_messages` (`?resolved=1` includes resolved threads). Board pins/popovers and board comment realtime events remain board-native; the built-in board `CommentsPane` is suppressed in Studio, the board comments button opens the Studio modal, replies send `sendToAgent` + `threadId`, and Resolve/Resolve all use board comment endpoints.
- **Opening a preview** — A fresh `message.created` event with an agent artifact for the signed-in requester opens the right-hand Studio panel in the active thread. Loading history or replaying an event leaves the panel alone. Preview links and artifact cards set `artifact` and `studioVersion` in the thread URL. Every artifact card opens Studio, including cards without a preview URL (selected by artifact id). Markdown attachment cards also open Studio: the first click promotes the `.md` file into a `doc` artifact so it renders as HTML and supports the same viewport comments. The iframe loads the version from the thread’s authorized artifact data. Ordinary external links keep their normal behavior.
- Thread header has a **Studio** toggle button. Agent tool `publish_artifact` appends an artifact message card and preview URL in the thread; Studio refreshes with thread messages.

## Studio comment polish + resizable Studio (2026-12-19)

- **Resizable Studio panel:** Studio width is stored in shell state (`studioWidth`, localStorage `shell-studio-width`, clamped 320–760px, default 460px) and dragged via the shared `PanelResizer` on its left edge; hidden on mobile overlays ≤1080px.
- **Anchored comment popover:** placing a viewport comment opens the composer next to the clicked point on the preview (measured and clamped/flipped inside the stage) instead of a composer at the bottom of the comments panel. Replies open inline inside the selected comment card.
- **Scroll-stable pins + hot reload:** `handlePreviewRequest` injects a small scroll/resize bridge script into HTML previews; it posts viewport/scroll dimensions to Studio via `postMessage`. New comments store document-space anchors (`space: "document"`) and pins compute viewport percentages from current scroll metrics, so they stay attached to the same content position while the preview scrolls. Legacy viewport anchors keep rendering at their stored `{x,y}` percentages. The same bridge handles `shell-preview:reload`: it fetches the new preview document, patches `<head>`/`<body>` in place (re-running scripts, updating `<base>` to the new version path), restores the prior scroll/visible anchor across layout changes, and reschedules metrics; `PreviewStage` keeps the original iframe node/src instead of remounting. `ArtifactStudio` also stays mounted across version updates so comments/modal/device/draft state is preserved.
- **Agent working state:** while a thread run is active, the Studio comments panel shows `StudioAgentStatus` (Breezy + friendly current step shimmer + pulsing dots) and the thread `RunCard` renders the live step with shimmer plus an animated skeleton, so both the comment box and left chat surface thinking/progress. Status text uses the shadcn `shimmer` utility (via `@/components/ai-elements/shimmer`) for pending/working/loading states: streaming plan/reasoning titles, tool `Pending`/`Running`/`Awaiting Approval`, activity summaries, in-progress plan steps, Studio working comments, desktop preparation, onboarding thinking, and shell/timeline loading labels.

## Studio comments modal + floating comment cards (2026-12-19)

- **All comments overlay:** the bottom comments drawer/launcher is removed. Comments open in a closeable `All comments` overlay on the right of the Studio viewport styled with the thread's light typography and rhythm: 20px muted avatars, 13px/500 author meta, 12px muted timestamps, 14px/1.55 body, small indented reply threads with a light left divider, muted selected-row highlight, and a light reply composer. `Resolve all` resolves actionable open root comments.
- **Comment actions dropdown:** one topbar trigger (comment+ icon + chevron) opens a shadcn dropdown with icon actions: `Add comment` (toggles canvas comment placement), `Comment pins` (toggle, checked when visible), `All comments` with count, and `Resolve all comments` (disabled when none are actionable). Pin visibility is controlled per Studio session.
- **Floating comment cards:** comments render as dark rounded bubbles matching the review-card reference: green initial avatar, author, relative time (`8d`), resolve/reopen check button, body with highlighted `@mention` tokens, and a `N reply`/`Reply` footer. Replies expand inline under the parent card with their own composer.
- **Focused thread overlay:** clicking `Reply` on a floating comment card opens a closeable single-thread `Comment thread` overlay on the right with only that thread and its reply composer open; clicking the reply count opens that same single-thread overlay with replies expanded. The separate `All comments` overlay remains available from the toolbar menu.
- **Pinned text** — Each tap sends its viewport point to the preview over a dedicated message channel. The composer quotes the returned text before submission, and the saved card shows the same quote. Submission waits for that tap’s response. If the preview does not respond within 500 ms or no text is available, the composer prompts for a description. Coordinates still position the pin.
- **Dismissal and drafts** — Clicking or tapping outside the active card, thread, list, or composer dismisses it and clears the selected pin. This includes the preview, toolbar, and the surrounding app. Escape dismisses one layer at a time. An outside tap leaves unfinished text in memory for that artifact version and thread. The next new pin on the same version restores unsent new-comment text. Cancel, Escape in an editor, or a successful send clears its text. Closing Studio releases drafts.
- **Resolution** — Only open threads have canvas pins. Resolving the root removes its pin and closes its floating card or focused thread. All comments retains the thread and replies with a green check to reopen it.
- **Readability** — Long comments scroll within the card, and the reply count and Reply action are independently accessible.
- **Preview pin selection:** pins are interactive buttons; clicking a pin always opens/refreshes the selected comment as a floating dark card anchored near its pin (`commentPopoverPlacement`); clicking the same pin again keeps it open (no toggle-off). The bubble stays inside the stage below any detected sticky or fixed top bar. The pin and bubble hide together when the anchor leaves the viewport or the pin’s touch area would overlap that bar. Both return as the content scrolls back into view.
- **Send to Breezy:** new-comment and reply composers are dark with a blue focus ring, show an `@Breezy` mention chip when auto-send is active, and include a persisted `Send to Breezy` checkbox (localStorage `shell-studio-auto-send-breezy`, default on) that sends `sendToAgent: true`; the server tags untagged bodies with `@Breezy`. Typing `@Breezy` (or `@Claude`; legacy `@Astra` still accepted) also triggers the agent even when unchecked. Agent replies render in the same comment thread with orange thinking-dot avatars/`Working…` progress then the final response, styled with `data-agent="true"`; selecting a thread expands its replies automatically. Animated `Thinking…` pill with Stop overlays the preview while a run is active.

## Project DESIGN.md style guide UI (2026-12-16)

- Project style guides live in **Library → Style guides** and, when present for the thread's project, as a `DESIGN.md` row in the thread context **Assets** section. Both open `StyleGuideDialog` (Name + `DESIGN.md` markdown textarea, loaded from `GET projects/:id/style-guide`; principal can Save/Clear, members read-only).
- Library lists one card per project (configured or not) and reads configured guides from `GET /workspaces/:id/style-guides`; thread context only shows the row when the project has a style guide.
- Dialog copy explains the guide is stored as DESIGN.md and injected into Breezy for every thread in the project.

## Library Sites (2026-12-16)

- Library → Sites fetches `GET workspaces/:id/sites` via transport; cards show title, clickable host URL, port, source thread, Copy URL, Remove (principal). Empty state points to asking Breezy to start a server and call `expose_port`.
- Sites expose live HTTP/WS ports at `https://<slug>.breezy.zsx.app/`; local dev uses Worker path fallback `http://localhost:8788/__site/<slug>/`.

- Library → Sites cards now include **Edit** (title/slug dialog with host preview) and in-app **Remove site** confirmation dialog, alongside Copy URL / external open.

## Friendly collapsed activity UI (2026-12-17)

- Thought blocks and tool calls now render as compact single-line rows (`shell-activity`), including thoughts while streaming; their full thought text/tool input/output open in an `Activity` dialog instead of expanding inline in the transcript.
- Friendly labels are derived locally in `src/shell/engine/friendly.ts` (`friendlyToolLabel`, `friendlyThought`, `friendlyRunStatus`): gerund labels while running, past-tense when done (e.g. "Running `/npm test/`" → "Ran `/npm test/`", "Reading “index.html”", "Published a live site on port 3000"), plus friendly fallbacks for unknown tools. Thought rows show a one-line snippet; active RunCard header shows the current friendly step (e.g. "Reading “a.md”").
- Libs: `friendly.ts` pure engine module with tests; activity details render in a shadcn Dialog; CSS moved from `.shell-tool-card` to `.shell-activity` token-based styles.

## Contextual response widgets (2026-12-17)

- New `thread/Widgets.tsx`: visual-first response cards:
  - **Weather:** condition-specific gradient card, large condition icon + temperature, location, condition label, high/low chips, optional summary.
  - **Team:** member cards with avatar + status shape (circle online, square away, diamond busy, hollow offline) and legend, roles/subtitle.
  - **Sites:** live site rows with status dot, title, host, external link.
- New `thread/widget-detect.ts`: fallback weather detection from plain assistant markdown (weather keyword + condition + temperature + location) renders a weather widget even for responses without an explicit widget part; explicit widgets suppress fallback.
- `MessageParts` renders `widget` parts (and inserts detected weather widget beside the markdown response); styles in `styles/widgets.css` with responsive/mobile rules.

## Member picker + live sidebar events (2026-12-17)

- **Invite people dialog:** "People in this workspace" picker lists existing workspace members not already in the thread (avatar, name, email, role) with instant **Add**; immediate snapshot refresh updates the thread collaborator count. Email invite link section kept for people outside the workspace.
- **Workspace events:** home reducer now applies `project.created/updated/deleted` (adds/renames/removes project groups, moves deleted project's threads to Unfiled) and ignores `workspace.refresh`; `useWorkspaceEvents` refetches home on `workspace.refresh`. CoS-created projects/threads and sandbox/library changes update the sidebar without a page reload.

## Declarative React Router routes + notification deep links (2026-12-17)

- Added `react-router-dom` to `@uikit/shell-ui`; `ShellApp` is wrapped in `BrowserRouter` with declarative `<Routes>` in `ShellApp.tsx`:
  - `/invite/:token` → InviteAccept
  - `/a/:accountId` (shell layout; legacy `/w/:workspaceId` redirects to `/a/`) with child routes `inbox`, `cos`, `library`, `drive`, `threads/:threadId`; index redirects to `inbox`; unknown paths fall back to account inbox.
  - `/` and other top-level paths redirect to `/a/<default-account>/inbox`; legacy notification links `/?workspace=...&thread=...` and `/?account=...&thread=...` redirect to the canonical `/a/:accountId/threads/:threadId` URL.
- `engine/routes.ts` has pure path builders/parsers (`accountThreadPath`, `parseShellRoute`, etc.); `actions.applyRoute` syncs URL route → shell state (`activeNav`, `activeThreadId`, `studioOpen`, `studioArtifactId`). UI navigation actions are wrapped in `ShellRoutes.createRoutedApi` so sidebar/account/thread/artifact/Studio navigation updates the URL; Studio open/artifact selection uses `?studio=1` / `?artifact=<id>`.
- Native push notification URLs point directly to `/a/<workspaceId>/threads/<threadId>` (the route's `accountId` segment is the workspace id resolved against `me.workspaces`); approval, access, and reply pushes open the target workspace home + project + thread. Artifact-comment pushes add `?studio=1&artifact=<id>&studioVersion=<version>&comment=<commentId>`; Studio selects that version, opens the artifact, and opens the matching comment thread (resolving replies to their root thread). Test pushes link to the current workspace inbox when available.
- Service worker `notificationclick` validates same-origin targets, focuses an existing Shell window and navigates it, or opens a fresh window if navigation fails; fallback URL reconstruction uses workspace/thread/artifact/version/comment metadata; SW cache bumped to `shell-pwa-v3`.
- Auth/bootstrap no longer parses/strips query deep links manually; AuthScreen OAuth `next` preserves `/a/...` notification deep links, `/invite/...`, and legacy root query links instead of discarding non-invite paths.

## Rich Markdown rendering: popup, download, tables, Mermaid, syntax highlighting (2026-12-17)

- Rewrote the thread markdown renderer (`thread/markdown/parse.ts`, `markdown-blocks.tsx`, `markdown.tsx`):
  - Block parser supports fenced code blocks, GFM tables with alignment, headings h1-h4, ordered/bullet/task lists, blockquotes, horizontal rules, and paragraph joining.
  - Fenced code blocks use `highlight.js` core with registered languages and aliases; custom theme-aware token colors in `styles/markdown.css`, language label, and copy button.
  - ` ```mermaid ` fences render diagrams via dynamic-imported `mermaid` (strict security, theme-aware dark/default, loading/error fallback with source).
  - Tables render in horizontally scrollable wrappers with responsive cells.
- Agent markdown responses render inline as plain markdown with no per-response preview/download toolbar. Markdown file attachments keep a **View** button that fetches the file and opens the same popup, alongside Download.

## Grouped activity trail, mobile tables, concise prompt (2026-12-17)

- **Grouped activity summary:** consecutive thought/tool parts (2+) render as a single `ActivityGroup` row using the same single-line activity UI, showing the last step's icon/friendly label + step count + status. Clicking the summary opens a scrollable Activity dialog with the step list (thought markdown, tool input/output, terminal/test/stack details) instead of expanding multiline rows in the chat. Single activity parts stay as one row and open the same details dialog. Implemented in `thread/ActivityParts.tsx` + `thread/ActivityDetails.tsx`; `MessageParts` groups parts via `groupRenderItems`.
- **Mobile tables:** `.shell-md-table` now uses `width: max-content; min-width: 100%` with `white-space: nowrap` cells inside the existing horizontal scroll wrapper (`-webkit-overflow-scrolling: touch`), so wide tables scroll horizontally instead of squeezing/wrapping unreadably in chat columns.
- **Concision prompt:** updated `sandboxSystemPrompt` (Breezy + CoS) and CoS prompt to default to shortest complete answers, tight bullets, no filler/recaps/tool-log dumps unless asked.

## Mobile keyboard viewport + composer alignment (2026-12-17)

- `useShellViewport` tracks visual viewport metrics into `--shell-vh`/`--shell-vv-top` on `<html>`; `.shell-root`, desktop sidebar container, and mobile sidebar sheet/overlay size from them. In iOS standalone/fullscreen mode with the keyboard closed, it uses `100vh` (CSS `display-mode` fallback too) to avoid iOS's shorter-than-screen visual viewport bottom strip; while the keyboard is open it uses pixel-based `visualViewport.height`/`offsetTop` (a focused text input on a coarse-pointer device forces open state even if WebKit shrinks `innerHeight` equally), so the layout still shrinks with the keyboard and keeps the composer above it. `html, body` use `overflow: hidden` + `overscroll-behavior: none`.
- Marks `data-keyboard="open"` when an input/textarea is focused on coarse pointers or visual viewport shrinks; mobile composer margin drops from safe-area bottom to 6px while keyboard is open.
- Composer alignment: attach/send buttons and textarea are uniform 36px height with centered icons; mobile hint hidden; attachment button aligns exactly with input.

## Flat asset cards + icon-only action buttons (2026-12-17)

- Removed redundant nested border/padding/background from file, artifact, and resource cards inside message bubbles; they now sit flat on the message surface with only the icon/copy/actions.
- Converted secondary icon+label buttons to icon-only with tooltips/aria-labels: markdown dialog Download, code block Copy, file attachment View/Download, artifact Open. Download actions keep full accessible labels.

## Fix stale/broken CSS asset fallback + SW v4 (2026-12-17)

- Worker now returns hard 404 for missing static asset paths (`/assets/*`, icons, fonts, `/sw.js`, `/manifest.webmanifest`) instead of falling through SPA `index.html` fallback with `200 text/html`.
- Service worker bumped to `shell-pwa-v4`; asset cache no longer stores `text/html` responses under `/assets/*` and ignores previously poisoned cache entries. `_headers` adds immutable caching for `/assets/*` and no-cache for HTML `/`, `/index.html`, `/ui/`, `/sw.js`.

## Markdown preview header fix (2026-12-17)

- Markdown popup/attachment preview header now shows the file name (e.g. `demo-doc.md`) prominently with a file icon and "Markdown preview" subtitle, a download icon, and an explicit close icon button (`aria-label="Close markdown preview"`). Header is non-shrinking with a bottom border and the body scrolls independently.

## Studio 2.0 polish (2026-12-17)

- **DESIGN.md presets:** `public/design-system-presets.json` bundles 138 DESIGN.md presets from `vustudio/opendesign` (Apache-2.0; product systems from VoltAgent/awesome-design-md MIT, skills from bergside/awesome-design-skills, kami from tw93/kami MIT; attribution embedded in JSON). Style guide dialog has a searchable, category-grouped preset picker that prefills the DESIGN.md editor; pure filter/group logic lives in `engine/style-guide-presets.ts`.
- **Drive actions:** artifact cards show icon-only Rename/Delete actions for principals or the creator; in-app dialogs use the existing `PATCH/DELETE /api/shell/artifacts/:id` routes and refresh the grid. Pure filtering lives in `engine/drive.ts`.
- **Realtime comments:** thread WS now carries `artifact.comment.created` and `artifact.comment.updated` events (persisted in `thread_events`, replayed on reconnect). Comment creation/resolve routes, MCP tools, and the agent `resolve_artifact_comment` tool announce events; creating a comment also sends Web Push to thread recipients except the author with a `?studio=1&artifact=<id>&studioVersion=<version>&comment=<id>` deep link that opens the artifact version and comment thread. Studio clears `comment` when switching artifact/version or closing Studio; `commentsRevision` in shell state triggers Studio detail + artifact-list refetch on events.
- **MCP artifact/comment tools:** `list_artifacts`, `get_artifact`, `rename_artifact`, `delete_artifact`, `create_artifact_comment`, `update_artifact_comment` (39 tools total).

## Mobile PWA status bar (2026-12-17)

- `apple-mobile-web-app-status-bar-style` is `black` (not `black-translucent`), keeping the standalone iOS topbar below the clock/notch/status bar; existing safe-area env insets still apply for browsers/landscape. Service worker cache bumped to `shell-pwa-v5`.

## Audit viewer (2026-12-17)

- Library → **Activity** (principal-only) lists workspace audit events with category-kind and actor filters, expandable JSON payloads, human-readable labels (`engine/audit.ts`), cursor-based "Load more", and thread deep links.
- Backend: `GET /api/shell/workspaces/:id/audit?limit=&before=&kind=&threadId=&actor=` backed by shared `audit/service.ts` (`listWorkspaceAudit`), also used by MCP `list_audit_events`. Response includes resolved actor name/email and thread title; sensitive payload keys (`secret`, `token`, `password`, etc.) are recursively redacted server-side.
- Retention: all audit rows kept for now; scheduled pruning is deferred.

## Reusable copy-link thread invites (2026-12-18)

- Invite dialog keeps the existing-workspace-member picker and replaces the email form with **Share invite link** → `Create invite link` → copyable `acceptUrl` (reusable, one thread, 7-day expiry).
- `/invite/:token` preview handles open links (`kind: "link"`, nullable email): signed-out users see "Sign in to join this thread"; signed-in users see Accept invite without email-mismatch gating; accepted panel opens the joined thread.

## First-class workspace management (2026-12-18)

- Account switcher Manage section: **New account** (dialog; creates account + default workspace + CoS thread and navigates there) and **Settings** (`/a/:accountId/settings`).
- Account settings page (principal only): Overview stats (projects, threads, sandboxes, members, pending invites), inline rename with live switcher/top-bar update, Team overview (account members + pending invites), Danger zone delete with confirmation and last-account guard. Members see a principal-only notice. Seats are unlimited for now (no seat stats).
- Shell state tracks `newAccountOpen` and route `settings`; shell actions add `setMe`, `addAccount`, `updateAccount`, `removeAccount`, and `openAccountSettings`.

## Workspace images (2026-12-18)

- Account settings includes **Account image**: preview, upload (PNG/JPEG/WebP/GIF ≤2 MB), and remove. The image appears in the switcher trigger and account menu; updating it immediately updates shell state via `updateAccount`.

## PWA auto-reload on release (2026-12-18)

- Vite injects a per-build `SHELL_BUILD_ID_VALUE` into the UI, emits `/version.json` (`{version}`), and replaces `__SHELL_BUILD_ID__` in `sw.js` so the cache name changes on every build (`shell-pwa-<build>`). `/version.json` and `/sw.js` are no-cache; SW registration uses `updateViaCache: "none"`. Deploys set `SHELL_BUILD_ID` to the git commit SHA; the profile menu shows the currently loaded build (short 7-char label for full SHAs, full value in title/aria).
- `src/app/auto-update.ts` polls `/version.json` every 30s plus on visibility/focus/online; on mismatch it reloads once per version (sessionStorage guard against reload loops). `controllerchange` reloads when a new SW replaces an existing controller (first install does not reload).
- Smoke tested with two builds served against one open page: changing release A → B triggered reload to the new main bundle and cleared the old SW cache.

## First-class projects + live API mutations (2026-12-18)

- Sidebar project management: principal-only **New project** button, project header action menu (**Rename** / **Delete**) with `ProjectDialogs.tsx`, optimistic state updates through `api.applyWorkspaceEvent` (project.created/updated/deleted) + WS echoes.
- Transport adds `createProject`/`renameProject`/`deleteProject`, `updateThread`/`deleteThread`, `revokeInvite`, and `subscribeAccount` (`/api/shell/account/ws`). `createThread` now applies the returned thread via workspace event instead of refetching home.
- Live reducers/state: `applyAccountEventToHome` handles `workspace.updated` and `resource.created/updated/deleted`; `teamRevision` bumps on `invite.created/revoked` and `team.changed`, refetching team overviews in account settings and Library; `workspace.deleted` removes the account from state; `workspace.updated` updates switcher/top-bar entries.
- `useAccountEvents` handles `account.refresh` by refetching `/me`; `useWorkspaceEvents` still refetches home only for `workspace.refresh` (sandbox invalidation). Open thread snapshots sync `thread.updated` from workspace events and fold `thread.resources.updated` into `resourceLinks`.
- Verified UI live updates with API mutations: project create/rename/delete in sidebar, thread create/rename/delete + open header rename, account rename in topbar, invite row appear/disappear in account settings team overview, and Library connector resource create/delete.

## Thread system notices (2026-12-18)

- System notices render as subtle full-width rows (`.shell-system-notice`): small info glyph, muted text, timestamp right-aligned, lighter border/background, no avatar and no author meta. `isSystemNotice` (`engine/messages.ts`) distinguishes system notices (system part present) from scheduled prompts (existing `ScheduledMessage` path).
- Notices arrive live over the thread WS as `message.created` events and persist in thread history across reloads. Verified notices for resource add/rename/unlink/delete, skill add/delete, workspace link/unlink, invite create/revoke, member add, and member join.

## Interactive approvals (2026-12-18)

- Approval cards render inside run cards with title, description, risk badge, redacted args preview, status (`Pending`, `Approved`, `Denied`, `Expired`, `Cancelled`), and decision metadata.
- Principal users get a shadcn Base `Questionnaire` decision form while pending (Approve/Deny choices + Submit decision) rendered by `ApprovalQuestionnaire` on top of `components/ui/questionnaire.tsx`; shared-thread non-principals see "Waiting for principal approval". Decisions call `transport.resolveApproval` (`POST /api/shell/threads/:id/approvals/:approvalId`) and update live through `run.approval_resolved`.
- `ApprovalActionsContext` supplies thread-scoped resolution actions without prop drilling; `useThreadApprovalActions` gates on workspace principal capability. Pending cards restore from thread snapshots after reload.

## Approval policy, resource editor, sessions (2026-12-19)

- Account settings adds **Approval policy** select (Destructive & external vs All mutations incl. shell & writes) with saved state and live account updates.
- Library resource cards are buttons opening `ResourceDialog`: Details (name + JSON config, or write-only notice for secret/vault), Linked threads (Link/Unlink), and Remove resource (two-step confirm). Config masking is enforced server-side and verified in UI (no secret value in DOM).
- Profile menu adds **Devices & sessions** dialog: lists active sessions with device labels, Current pill, per-device Revoke, and Sign out other devices. Refreshes after revoke; current-session revocation is intentionally via Sign out.

## Minimal thread styling (2026-12-19)

- Thread turns follow the minimal shadcn AI Elements composition: user messages are right-aligned muted bubbles; assistant messages, run cards, and system notices are borderless plain content; each message keeps a small inline avatar in its meta row for multiplayer identity; agent markdown responses render inline without preview/download toolbar icons; chain-of-thought, reasoning, tool, and plan rows use compact borderless trace-like headers with subtle indented content; removed the legacy boxed/bordered thread-card styling.
- Thread typography uses one AI Elements-aligned scale from `--shell-thread-*` tokens: 14px/1.55 body, 13px dense (code, tables, test/stack results), 12px/1.4 captions (metadata, status, counts), 16px primary icons, and 14px inline metadata icons. Timeline rows, activity panels, tool details, plan sections, and markdown blocks share an 8px vertical rhythm with 24px content indentation under activity/plan headers.
- Attention stays on content and muted metadata instead of nested card borders, muted fills, and status pills.

## Topbar breadcrumbs + unified thread actions (2026-12-19)

- The topbar holds the sidebar toggle followed by breadcrumbs (`workspace / project / thread` on threads, `workspace / section` elsewhere; `engine/breadcrumbs.ts`). On narrow screens only the current crumb remains.
- The topbar holds breadcrumbs plus the context toggle; the minimal thread context header holds a direct copy-thread-link icon and Close, while participant management lives in the context Participants section. Read-only remains a topbar badge. The context panel opens as a right-anchored overlay/dropdown below the topbar toggle rather than a layout column; outside click, Escape, or Close dismisses it. Studio opens from Assets rows (and artifact links), not a context-header toggle.
- The composer details menu moved from the topbar into the footer as a single icon-only shadcn Base dropdown beside the send button; its menu combines Model, Thinking level, Mode (Build/Plan), and Dictation language (when speech is configured). Members see read-only model/plan badges plus the menu only when they can change dictation language.
- The old separate thread header row is gone, giving the timeline/plan more vertical space.

## Studio topbar + style guide relocation (2026-12-19)

- Studio panel now has one unified 52px top bar matching the thread topbar height (50px under 820px): left artifact selector dropdown (kind icon + title + chevron) and right-aligned version dropdown (`vX`), device dropdown (Desktop/Tablet/Mobile icons), comment actions dropdown, and open-in-new-tab with shared compact tool-trigger styling. The separate `.shell-studio-toolbar` row, `Studio / Artifacts` title, header refresh button, manual preview reload button, style-guide icon, and panel Close button are removed; published versions and version selection reload automatically.
- Studio artifact/board tabs use UI SDK `Tabs` (`TabsList`/`TabsTab`) styled as rectangular tabs in `.shell-studio-tabs`: 52px desktop / 50px≤820px (same height as the thread topbar), 13px/1.5/500 labels aligned with topbar breadcrumbs, square rectangular tabs with reduced horizontal padding, muted inactive tabs and an active tab background that connects to the panel. Each tab has a fixed slot close `X` (selected, hover, or keyboard focus) that removes the tab; closing the last tab closes Studio. Visited artifact/board panes stay mounted and hidden while inactive so tab switches preserve their preview iframe, comments, drafts, and device state; tab selection updates the URL with `replace` and does not remount the Shell window.
- Project `DESIGN.md` guides moved out of Studio: Library gains a **Style guides** category (project cards open the editor, configured or not), and thread context Assets shows a `DESIGN.md` row when the thread's project has a guide.

## Virtualized day-grouped timeline (2026-12-19)

- Timeline uses `@ui-sdk/core` `createVirtualizer`: absolute rows with `measure()`, overscan 6, stable keys (`day:*`, `message:*`, `run:*`), memoized message/run rows, and markdown parse/highlight LRU caches. Only ~18-25 rows render for a 130-message thread.
- Messages are grouped by local calendar day (`Today`, `Yesterday`, or localized date) with sticky date dividers; day headers are recalculated when older messages prepend.
- Initial snapshot loads last 50 messages; scrolling near the top when not pinned fetches older pages via `GET /threads/:id/messages?before=` and restores the anchored message position (computed via virtualizer starts, skipping day headers). Pin-to-bottom sticks only while the user is near the bottom; prepending older messages does not jump to bottom.
- Local perf smoke: 130-message temp thread, 24 rendered DOM rows, 2s continuous scroll oscillation averaged 60 FPS (avg frame 16.67 ms, p95 17 ms, max 33 ms). Lazy load verified to fetch 50 then remaining 30 messages with preserved scroll anchor.

## Plan mode + boxed plan lists (2026-12-20)

- Composer details menu includes the `Build` / `Plan` mode radio group (`PATCH /threads/:threadId/mode`, principal-only, persisted on `threads.plan_mode`). Members see a read-only Plan badge. Mode changes broadcast `thread.updated` and update the composer placeholder.
- In Plan mode the agent prompt requires read-only investigation followed by `propose_plan`; `ThreadAgent` blocks mutating tools until the principal approves and the plan becomes active. Approving a plan switches the thread to Build mode automatically and resumes execution against the plan.
- Plan cards start collapsed by default; expansion is persisted in `localStorage` per thread/plan (`shell-plan-open:<threadId>:<planId>`). Collapsed proposed plans hide their step list and approval footer until expanded; active/completed plans restore their last expanded state.
- Proposed and active plan cards use the shadcn card surface (`background`, border, radius), step/queue rows with `border-bottom` separators, and a `300px` internal scroll box so long plans do not cover the thread. Proposed plan CTA reads **Approve & build**; Deny remains.

## Lazy speech-to-text dictation (2026-12-20)

- Low-resource devices use **Cloudflare Workers AI** `@cf/openai/whisper-large-v3-turbo` by default when the `AI` binding is available: the browser records compressed audio with native `MediaRecorder` (Opus/WebM/OGG or M4A, max 120 s), uploads multipart audio to `POST /api/shell/speech/transcribe`, and inserts the returned transcript at the captured cursor. Dictation language defaults to **Auto** (Whisper auto-detect); English/Russian overrides live in the composer details menu and persist in `localStorage`.
- The streaming self-hosted **ox-whisper** WebSocket path remains as fallback when `AI` is unavailable and `OXWHISPER_URL` (`ws://` or `wss://`) is configured; Auto resolves to English/Russian from the browser locale for that streaming endpoint.
- `GET /api/shell/speech/config` returns `{ enabled, provider, wsUrl }` (`provider: "cloudflare" | "oxwhisper" | null`). `SpeechToTextButton` lazy-loads only the recorder/session chunk on first dictation, uses the language from composer settings, and shows connecting/listening/stopping states.
- Cloud transcription helpers/limits live in `shell-api/src/speech/transcribe.ts` with tests in `tests/speech-transcribe.test.ts`; config parsing and Cloudflare audio upload are covered by speech-config and HTTP transport tests.

## Principal-only account switcher + Shared with you (2026-12-27)

- Account switcher keeps its top-of-sidebar trigger and dropdown layout. The account list and `⌘1`–`⌘9` shortcut mapping now include only workspaces where the user is principal (`accountSwitcherModel` in `engine/accounts.ts`); member workspaces are no longer switchable accounts. Principal accounts stay reachable from a member workspace; member-only users see the existing shared-accounts note.
- Sidebar adds a **Shared with you** group (below Threads for principals, in place of Threads when the active home is a member workspace). Member workspaces render as collapsible project-style rows; expanding fetches `listWorkspace` for that workspace (or reuses the active member `home`) and lists its shared threads with the read-only lock mark. Rows only expand/collapse; opening a thread calls `openSharedThread` and navigates to `/a/:workspaceId/threads/:threadId` (routed in `ShellRoutes`). Shared rows carry no role label.
- `SidebarKeyboard` adds a `shared` row kind: Right opens/focuses children, Left collapses/returns to parent. Pure helpers (`principalAccounts`, `memberAccounts`, `accountSwitcherModel`, `sharedWorkspaceThreads`, `sharedWorkspaceKey`) are covered by `shared-workspaces.test.ts`; the component is covered by `shared-with-you.test.ts`.

## Shared threads stay in the active account (2026-12-27)

- Clicking a shared thread in **Shared with you** no longer switches the whole shell to the member workspace. `openSharedThread(threadId)` now navigates to `/a/:activeAccountId/threads/:threadId` (routed in `ShellRoutes`) and the action leaves `activeAccountId`/`home` untouched, so the sidebar, nav, account header, and Threads tree stay on the user's active account while the main column loads the shared thread snapshot.
- Thread-scoped capability checks use `capabilitiesForThread(me, home, thread)` instead of the active-home role: when the snapshot's `workspaceId` belongs to a member workspace, UI controls fall back to member capabilities (approvals, invites, model/mode edits, resource linking, thread welcome, studio editing, context panels). `ContextChangedFiles` and studio project-guide lookups prefer the thread's workspace id.
- Topbar shows a **Shared** badge when the open thread belongs to a different workspace than the active home.
- Tests: `shared-workspaces.test.ts` covers `capabilitiesForThread` and `openSharedThread` keeping `activeAccountId`; `shared-with-you.test.ts` updates the open callback to `threadId`.

## Thread composer drafts (2026-12-27)

- Unsubmitted composer text is persisted per workspace, signed-in user, and thread in `localStorage` under `shell-composer-draft:<workspaceId>:<userId>:<threadId>` (`engine/composer-drafts.ts`, value `{ text, updatedAt }`). Every composer change writes the draft synchronously, so a reload, route change, or thread switch never loses typed text; opening a thread restores its saved draft, including the CoS thread and in-thread Studio/artifact/board navigation.
- Drafts are scoped per workspace, user, and thread: switching threads shows that thread's own draft (or an empty composer), switching workspace resets the composer, and another signed-in user or workspace on the same browser never sees someone else's text. The workspace is the thread's own workspace (`threadWorkspaceId` from the snapshot, or the listed thread/inbox entry), so a shared thread opened from **Shared with you** while another account is active keeps one draft under the member workspace and restores it once its snapshot loads. Prefilled prompts (`openThreadPrefilled`) are saved as drafts too.
- A successful send clears the draft (the composer is emptied); a failed send restores the text to its own thread's draft (and to the composer only if that thread is still open). Empty or whitespace-only text clears the draft.
- Storage stays bounded to the 50 most recently updated drafts (oldest pruned first; the active thread's key is never pruned). A quota error prunes other drafts and retries once; unavailable or blocked storage degrades to a no-op without affecting the in-memory composer. Covered by `tests/composer-drafts.test.ts`.
