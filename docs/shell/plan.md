# Shell implementation plan

Read [README.md](README.md), [architecture.md](architecture.md), and the
relevant frontend/backend doc first.

## Status

- **@-mentions for resources and teammates (2026-12-27)** — Thread composer `@` opens a mention picker (People in this thread → In this thread → Library groups; secrets/vaults excluded; no toolbar button). Composer is a contenteditable inline-chip field (baseline-aligned `inline-block` chips, atomic Backspace, `@{m:…}` token serialization for drafts/speech); picking inserts a resource chip or teammate avatar chip. Messages carry a structured `mention` part `{ kind, id, label }`; consecutive text+mention parts render in one inline paragraph; resource chips deep-link to Library (site → live URL new tab, board/design/file/mailbox/skill/connector/workspace/other; `?resource=` resolves category) and resolve labels live by id with an Unavailable state for archived/deleted ones. Sending auto-links mentioned resources inspect-only (`linkMentionedResources`, broadcasts `thread.resources.updated`); teammate mentions push-notify thread collaborators (`notifyMentions`). Agent input serializes `@Name [resource:kind id=…]` / `@Name [user:…]`. Design mockup approved 2026-12-27.
- **Shared threads stay in the active account (2026-12-27)** — `openSharedThread(threadId)` now opens shared threads in the active account route (`/a/:activeAccountId/threads/:threadId`) without switching `activeAccountId`/`home`; sidebar, nav, and account header stay on the user's account while the main column shows the shared thread. Thread-scoped capabilities use `capabilitiesForThread` so shared threads keep member-scoped controls, and the topbar shows a **Shared** badge.
- **Principal-only account switcher + Shared with you (2026-12-27)** — The account switcher lists and switches only workspaces where the user is principal (`accountSwitcherModel`; ⌘1–⌘9 filter to principal accounts). Member workspaces are no longer switchable accounts and instead render in a new sidebar **Shared with you** group below Threads (project-style collapsible workspace rows with nested read-only shared threads, loaded via `listWorkspace` and opened through `openSharedThread`). Member-only users see the switcher note, Inbox + Drive nav, member access note, and Shared with you. No role labels on rows; tests cover the model and group; sidebar keyboard supports `shared` branches.
- **CI prod deploy, docs and changelog (2026-12-27)** — Added `.github/workflows/deploy.yml` (runs after CI succeeds on `main` or manual dispatch): publishes a GitHub release for the commit (`scripts/breezy-dev/release.mjs`, generated notes), builds `shell-ui` with `SHELL_BUILD_ID`, builds Vocs docs full-static with `basePath: /docs`, embeds docs into `packages/shell-ui/dist/docs` (`pnpm docs:embed`), applies remote D1 migrations, deploys Worker, smoke-tests `/api/health`, `/version.json`, `/docs/`, `/docs/changelog/`, and removes the release if deployment fails. Vocs changelog uses `Changelog.github` + `::changelog` rendered from GitHub Releases (`packages/docs/src/pages/changelog.mdx`). CI now passes `GITHUB_TOKEN` for docs/changelog builds.
- **Breezy Dev maintainer workflow (2026-12-27)** — Added the maintainer-only `breezy-dev` setup: `ZSX` workspace project `breezy-dev` with Vladimir/Jonah threads both linked to the `breezy-dev` sandbox. Added worktree tooling (`scripts/breezy-dev/`): scaffold creates branch/worktree, per-worktree env (ports, `.dev.vars`, Vite env), local migrations and isolated Cloudflare preview Worker/D1; `pnpm breezy:preview` deploys and health-checks the preview; `pnpm breezy:winddown` removes worktree/branch and preview resources; `.github/workflows/breezy-dev-cleanup.yml` cleans previews and branches when `breezy/*` PRs close. Preview env serves built UI assets and uses dev-login. See [breezy-dev.md](breezy-dev.md).
- **Build identity in profile menu (2026-12-27)** — `shell-api deploy` builds with `SHELL_BUILD_ID=$(git rev-parse HEAD)` so `/version.json` and `sw.js` cache name use the git commit SHA; the profile menu shows the loaded build (short 7-char label for full SHAs, full value in title/aria).
- **iOS standalone bottom-gap fix (2026-12-22)** — Installed iOS PWAs report `visualViewport.height` one status bar shorter than the screen with `viewport-fit=cover`. `useShellViewport` now uses `100vh` for `--shell-vh` in standalone/fullscreen mode while the keyboard is closed (visual-viewport px only when keyboard opens), with a CSS `display-mode` fallback for `html/body/#root`; mobile sidebar sheet/overlay size from `--shell-vh`/`--shell-vv-top` so drawers extend to the bottom edge. Focused text inputs on coarse-pointer devices force keyboard-open visual-viewport sizing even when iOS shrinks `innerHeight` equally, keeping the composer above the keyboard. The `100vh` workaround requires `apple-mobile-web-app-status-bar-style="black-translucent"` in both Shell HTML entrypoints; opaque `black` leaves the layout viewport below the status bar while `100vh` spans the full screen, pushing the composer below the fold.

- **Microsoft 365 connector (2026-12-21)** — Added Microsoft Graph connector in `packages/connect` + `shell-api` using separate `MICROSOFT_CONNECT_CLIENT_ID`/`MICROSOFT_CONNECT_CLIENT_SECRET`/optional `MICROSOFT_CONNECT_TENANT_ID` (`common`): Outlook mail read/search/drafts/send, all user calendars and events with optional Teams links, and OneDrive files/Word `.docx` documents. Migration `0028_microsoft_connect` stores sealed tokens; principal-only connect/status/disconnect routes, Library → Connectors card, MCP resources (`shell://workspace/{id}/microsoft*`), and MCP/CoS/principal thread tools mirror Google. Sends and destructive deletes require approval. Microsoft Entra app `Breezy Connect` is registered (client ID `7de40813-88e5-465e-8c8d-adbcee5d18d6`, tenant default `rusintezgmail.onmicrosoft.com`; multitenant + personal accounts), both redirect URIs added, 9 delegated Graph permissions granted for Default Directory, Worker secrets uploaded, migration `0028` applied remotely, and code/privacy policy deployed. Setup in [microsoft-connect.md](microsoft-connect.md).

- **Studio preview in-place hot reload (2026-12-20)** — Artifact version updates no longer remount the iframe/ArtifactStudio. `PreviewStage` sends `shell-preview:reload` to the preview bridge, which fetches the new HTML and patches head/body in place (updated `<base>`, re-run scripts) while restoring scroll and the top visible anchor; Studio comments/device/draft state survives version updates. Fallback reload restores scroll via sessionStorage.

- **Jam board Studio comments/title (2026-12-20)** — Embedded Jam boards now hide the duplicate board title chrome, rename inline from the Studio tab (double-click/F2 -> `renameBoard` + board list refresh), and reuse the Studio native comments modal/list through a board comment adapter (open/resolved threads, replies with `sendToAgent` + `threadId`, Resolve/Resolve all); board pins/popovers, comment realtime events, and `CommentsPane` suppression remain in `@uikit/board`.
- **iOS composer-offscreen fix (2026-12-27)** — Constrained Shell height chain with flex layout instead of percentage thread-view height: `.shell-main`/`.shell-main-column`/`.shell-inset` are height-constrained flex containers, `.shell-thread-view` fills with `flex:1; min-height:0; height:auto`, `.shell-composer-wrap` is `flex:none`, and `.shell-timeline` takes remaining scroll height. Keyboard-open detection now requires the visual viewport to also be shrunk relative to screen height, so a lingering focused textarea after keyboard dismissal no longer keeps pixel viewport sizing. Fixed composer below fold on iOS standalone.

- **Google Workspace connector (2026-12-20)** — New `packages/connect` (`@uikit/connect`) package owns Google OAuth/client/tool definitions (non-sensitive scopes plus sensitive `gmail.send`; Gmail labels and send, app-created + public Calendar events with Meet links, `drive.file` Drive/Docs/Sheets/Slides, Meet space settings; Contacts excluded) for a separate Google OAuth app (`GOOGLE_CONNECT_CLIENT_ID`/`GOOGLE_CONNECT_CLIENT_SECRET`, callback `/api/shell/connect/google/callback`). Shell API migration `0026_google_connect` adds sealed per-account connections + tracked app calendars, principal-only connect/status/disconnect routes, Library → Connectors UI, MCP resources (`shell://workspace/{id}/google*`), and tools/resources on MCP, CoS, and principal thread agents. Google Cloud project `breezy-connect` is published (External/In production, non-sensitive scopes, Web client with prod+local callbacks, privacy policy at https://privacy.zsx.app/), Worker secrets uploaded, and remote migration applied. Setup guide: [google-connect.md](google-connect.md).
- **Board comments/versions/shares + Drive (2026-12-20)** - Board comments now use the shared board WebSocket hub for live updates, support Send to Breezy with idempotent board-comment agent runs, per-user unread/read state (migration 0024), push/audit conventions, and `?comment=` focus. Boards gained history versions (autosave + manual snapshot + restore), read-only public share links (migration 0025, revocable, unauthenticated `/api/public/boards/:token` with rewritten asset URLs), Library thread-link/access management, templates, Drive cards/search, and copy-link in Studio. ThreadAgent board context now sends deltas against the last snapshot instead of full outlines each turn; ui-sdk bridge is restricted to view/navigation actions (board edits stay on audited `board_apply`).

- **Jam boards in Studio tabs + agent tools (2026-12-20)** — `shell-api` now owns tenant-scoped Jam boards: migration 0023 (`boards`, board comments), `BoardDO` per board, `/api/shell/boards/*` REST + WebSocket routes, R2 assets/thumbnails, thread-resource linking, comments, audit, and workspace invalidations. Access derives from account principal or `thread_resource_links` (writable linked thread = editor, read-only/viewer link = viewer); no `board_members` table. `shell-ui` adds Studio tabs for artifacts and linked boards, embedded `BoardApp` with injected Shell cloud/comments runtime (standalone agent/share/auth/version chrome hidden), Library → Boards management, thread-context board rows, and clickable `jam_board_embed` cards. ThreadAgent, CoS, and MCP gain `list_boards`, `board_outline`, `board_read`, `board_search`, `board_apply`, `board_comments`, `board_comment_reply`, `board_resolve_comment`, `board_create` (principal-only), plus thread board briefs. `ui_snapshot`/`ui_query`/`ui_act` proxies the open tab's `@ui-sdk/react/agent` bridge over a thread-scoped WebSocket; the board primitive exposes `applyAgentActions`, selection, tool, title, undo/redo, and fit actions to the bridge.

- **Archive instead of delete (2026-12-20)** - Added `archived_at` migration 0022 and archive flows for projects, threads, Library resources/skills, Studio artifacts, sites, and style guides. Archived records are hidden from active lists/thread context/public site routing; archive view is deferred. UI delete actions replaced with Archive except workspaces/accounts; MCP/CoS tools renamed `archive_*`; new routes are `POST .../archive`. Existing delete endpoints for those content types removed.
- **Workspace shell dock (2026-12-20)** - Added multi-tab terminal support (migration `0024_shell_tabs`, shared per-sandbox tab list/new/close, per-tab Sprites session reattach/replay, active-tab persistence), ghostty-web bottom `TerminalDock` with resize persistence/reconnect/close, and Workspaces `...` menu **Shell** action. Closing the dock closes all tab sockets so Sprites ends sessions after its 30s grace period and naturally suspends when idle.
- **Plan mode + Cloudflare speech + unlimited seats (2026-12-20)** — Added persistent per-thread Plan/Build mode (`threads.plan_mode` migration 0021, composer dropdown, principal-only `PATCH /threads/:id/mode`, Plan-mode prompt + mutation-tool gate, approve clears mode to Build); boxed/scrollable plan cards with border-bottom rows; Cloudflare Workers AI `@cf/openai/whisper-large-v3-turbo` batch dictation via native `MediaRecorder` + `POST /speech/transcribe` (ox-whisper streaming fallback); removed `seatLimit`/seat stats (unlimited seats for now).
- **Company brand import (2026-12-20)** — [Brand setup](onboarding-spec.md#company-style-guide) uses the Breezy v1 `brand-style` skill, Browser Run measurements and validated writing suggestions. Owners can review a sample and download the guide and CSS. The existing save and project override paths supply Studio with design tokens and reusable HTML patterns. Verify a live import with the hosted browser and model after deployment.

- **Onboarding v2 (2026-12-20)** — [Workspace setup and test plan](onboarding-v2.md). Replaced the setup wizard with a resumable sidebar checklist for threads, projects, company brand setup and teammate invites, derived live from product data with persisted hide/collapse/skip preferences (migration 0027). Pending actions open their existing dialogs/settings; Studio links into the company guide editor with a preserved return path; invited teammates get a thread welcome instead of owner setup. Gmail and Microsoft 365 remain “Coming soon” placeholders outside progress. Version 1 API/data and deep links are preserved. Remaining validation: browser/Playwright journeys, live provider validation and mobile sign-off.
- **Inbox reads (2026-12-19)** — Opening an inbox row or its command palette result acknowledges the displayed reply immediately. Same-workspace refreshes preserve newer read timestamps.

- **Onboarding (2026-12-19)** — [Spec and test plan](onboarding-spec.md). Uses a private setup conversation with editable AI writing help, one optional follow-up, local fallback and inline actions in any order. Includes resumable setup records, invite-aware entry, member welcome card, URL-first company brand guide and component-library generation with manual fallback, style-guide CRUD and inheritance, preference controls, teammate invites, account settings editor, and private CoS personalization. Migration 0019 is applied. Remaining validation: browser/Playwright journeys and mobile sign-off; optional model-assisted fact extraction remains rule-based.

- **Date:** 2026-12-16
- **State:** **deployed at https://breezy.zsx.app** (`/` and `/ui/`), Worker
  `uikit-shell-api` with custom domain `breezy.zsx.app`, D1 `uikit-shell`, R2
  `uikit-shell-assets`, and Workers static assets from `packages/shell-ui/dist`.
  Google OAuth callback is `https://breezy.zsx.app/api/auth/callback/google`
  (same Google client as Jam). First Google sign-in creates the user, personal
  account + workspace, CoS thread, and default sandbox; invite links
  (`/invite/:token`) are accepted after signing in with the invited email and
  grant member access to that shared workspace/thread only. Local dev uses
  `/api/auth/dev-login` (disabled in production) and has no mock data.
- **Implemented:** OAuth/session auth middleware, real workspaces/members,
  invite preview/accept, WorkspaceDO invalidation, ThreadAgent on pi-durable
  `PiHarness`, DeepSeek runs with streaming thinking/tool cards, sandbox
  create/link/exec/read/write/list/delete with workspace default sandbox
  provisioning, web_search (native Workers AI + open-index fallback) and
  web_fetch, real Library view (sandboxes + resources), new-thread sandbox
  chooser, deep-link `/ ?workspace=&thread=`, sign out, real-sidebar profile
  menu with theme + sign out. Fixture transport/preview/demo profiles removed.
- **MCP/CoS (done 2026-12-16):** 28 MCP tools + workspace/thread resources at
  `POST /api/mcp` with hashed bearer tokens created from Library → Agent
  access; shared workspace service enforces principal/member permissions and
  writes audit events. CoS threads now install the full workspace toolset with
  a CoS prompt (inspect, organize, fix access, share resources, follow up in
  threads, summarize work/blockers). Thread deletion broadcasts
  `thread.deleted`. Agent runs now allow **200 tool rounds per turn**
  (`MAX_TURNS_PER_RUN`, applied to new roots and reconfigured on existing
  threads before each run) for autonomous builder work.
- **Attachments + PWA notifications (done 2026-12-16):** R2 thread files with
  upload/download UI and agent `attach_file` tool; installable PWA manifest/SW
  with offline shell caching; Web Push subscriptions + VAPID delivery for agent
  replies, profile-menu notification controls and test push. Stale/queued run
  reconciliation + single active RunCard fix the stacked-thinking bug.
- **Wishlist spec (2026-12-16):** see [studio-drive-spec.md](studio-drive-spec.md) for the preserved high-fidelity spec covering Studio backport + comments, Drive tab, Studio 2.0 (sites/viewport comments/style guides/skills/stretch), right-side preview browser, local preview hosting, and plan mode, with sequencing/open questions.
- **Library categories + workspaces + desktop (done 2026-12-16):** Library root is a 12-tile resource category grid (Workspaces, Teammates, Schedules, Skills, Connectors, Files, Sites, Designs, Boards, Mailboxes, Vaults & secrets, Other) with live counts, category views (real teammates + pending invites), and Workspaces category with plus tile/actions; detail view with Desktop/Files/Stats tabs (file tree, utilization metrics, ports/services, on-demand KasmVNC desktop proxied on `desktop.breezy.zsx.app`) with signed session cookie; UI wording standardised to workspace(s); Sprite name trailing-hyphen bug fixed; migrations 0006/0007.
- **Schedules/reminders (done 2026-12-16):** thread/CoS schedules as Lifecycle host jobs (Lifecycle alarm + PiHarness steering), timezone-aware recurrence (once/daily/weekdays/weekly/interval), system messages with idempotent occurrence keys, `schedule_create/list/cancel` agent tools, principal workspace schedule list fanout + Library Schedules UI/cancel; no D1 schedule table or new DO tables. Follow-up: Thread context Schedules section with member-safe thread routes, creator/principal cancel ownership, scheduled message card styling, stop jobs on deleted/read-only threads.
- **Library skills management (done 2026-12-16):** principal-only CRUD over `kind='skill'` resources stored in `config_json` (no migration); Library Skills category with cards + New skill + editor/delete dialog; no built-in skills seeded and no agent skill injection yet — next step is skill linking/consumption in ThreadAgent (Cloudflare Agents skills extension) and curated starter skills if wanted.
- **AI Hero skills + linking/consumption (done 2026-12-16):** bundled 27 MIT AI Hero skills (engineering + productivity) with attribution/provenance; Library shows read-only built-ins; ThreadAgent installs Cloudflare Agents `pi skills` extension (`activate_skill`, `read_skill_resource`); custom workspace skills linkable in Thread context and injected via dynamic `thread-skills` prompt section; thread resource link/unlink UI + principal-only API.
- **Chief of Staff custom prompt (done 2026-12-16):** CoS prompt rewritten around triage → delegate → organize → follow-up/back-and-forth → synthesize; always-available executive operator; projects/thread management, agent briefs, read_thread follow-ups, schedules, consumable TL;DR briefings, guardrails; CoS composer placeholder updated.
- **Mobile PWA safe-area fix (done 2026-12-16):** iOS standalone status-bar overlap regression fixed with env(safe-area-inset-top/bottom/left/right) on topbar/sidebar/context/root; SW cache bumped to `shell-pwa-v2`; mobile 414×896 toggle/sidebar verified.
- **Studio/Drive foundation (done 2026-12-16):** artifacts/versions R2 snapshots + migration 0008, isolated preview origin `preview.breezy.zsx.app`, agent `publish_artifact` + `resolve_artifact_comment` + open-comment prompt injection, comments API, workspace/thread artifact listing scoped by role, Drive tab, right-side Studio panel with iframe preview/device presets/version select/viewport comment pins, thread Studio toggle.
- **Project DESIGN.md style guides (done 2026-12-16):** Breezy/OpenDesign DESIGN.md convention adopted; migration 0009 project_style_guides; principal-only PUT/DELETE + member GET; dynamic project-style-guide prompt section injected into ThreadAgent for threads in the project; agent tool set_style_guide; Studio header Style guide dialog (Name + markdown editor/clear). Agent verified to answer from injected DESIGN.md content. Breezy's ~143 design-system DESIGN.md presets not imported yet.
- **Sites (done 2026-12-16):** `x.breezy.zsx.app` live port exposures; migration 0010 sites + sandbox_portals; per-sandbox Python portal reverse proxy service (`http_port: 18080`) with HTTP/WS forwarding and secret; Worker wildcard route `*.breezy.zsx.app/*` + host dispatch; expose_port/list_sites/remove_site agent tools + bundled expose-sites skill; Library Sites UI (open/copy/remove). Desktop proxy routes through portal when installed; fresh desktop bootstrap no longer claims http_port 8080. DNS wildcard `*.breezy.zsx.app` (proxied) still required in zone. Local end-to-end verified via agent exposing Python HTTP server on port 3000.
- **Sites follow-up (done 2026-12-16):** MCP/CoS site management tools (`list_workspace_sites`, `expose_workspace_site`, `update_site`, `delete_site`) + CoS prompt; Library Sites edit title/slug dialog and in-app delete confirmation.
- **Friendly collapsed activity UI (done 2026-12-17):** thought blocks and tool calls collapsed by default into single-line rows with icons, status, and human-friendly labels (running gerund / done past-tense), thought one-line snippets, expandable details; active RunCard header shows current friendly step label. Tests added in `tests/friendly.test.ts`.
- **Contextual visual response widgets (done 2026-12-17):** `widget` message part + `show_widget` agent tool for weather/team/sites; team context section for principal; icon-first visual cards (weather gradient card, team member status shapes/legend, sites rows); client-side weather fallback detection for plain markdown; verified locally with real agent team + weather widget responses and screenshots.
- **Member picker + live workspace events + access notifications (done 2026-12-17):** direct add of existing workspace members to threads via picker/API/CoS tool, Web Push notification on thread access, project CRUD workspace events + `workspace.refresh` invalidation for sidebar live updates; verified local browser invite Bob instantly + CoS-created project appearing in sidebar without reload.
- **React Router DOM declarative routes + notification deep links (done 2026-12-17):** react-router-dom 7, browser routes `/w/:workspaceId/{inbox,cos,library,drive,threads/:threadId}` + `/invite/:token`, route→state sync, Studio `?studio=1`/`?artifact=`, legacy `?workspace=&thread=` redirect, push URLs `/w/.../threads/...`, SW v3 click focus/open absolute URL. Verified local navigation/studio/deep links.
- **Markdown viewer upgrade (done 2026-12-17):** markdown popup + `.md` download toolbar on agent markdown, markdown attachment preview, GFM tables, fenced code with highlight.js syntax highlighting + copy, dynamic Mermaid diagram rendering; parser tests.
- **Activity trail grouping + mobile tables + concision (done 2026-12-17):** consecutive thoughts/tool calls collapse into one summary row (last label + step count); expanding reveals individually expandable steps; tables scroll horizontally with nowrap natural widths on mobile; concise-response system prompt instructions for Breezy/CoS. Verified local summary/step expansion and table scroll styling.
- **Mobile keyboard/composer fix (done 2026-12-17):** visualViewport-driven `--shell-vh` root sizing, keyboard-open safe-area margin override, uniform 36px composer controls and centered attachment icon, mobile hint hidden.
- **Flat cards + icon-only buttons (done 2026-12-17):** removed nested card borders/padding/bg on file/artifact/resource parts; converted utility buttons (markdown open/download/copy, attachment view/download, artifact open) to icon-only with aria-label/title.
- **CSS asset fallback hardening (done 2026-12-17):** static asset misses return 404 (no SPA HTML poisoning), SW cache v4 ignores non-asset content types, `_headers` immutable assets/no-cache HTML; fixes broken unstyled Safari/PWA sessions caused by stale cached HTML served as CSS.
- **Markdown preview header close fix (done 2026-12-17):** popup header shows filename + file icon + explicit close X button; header fixed above scrolling body.
- **Production Sites verified + hardening (done 2026-12-17):** wildcard DNS resolves; verified production `https://<slug>.breezy.zsx.app` HTTP, SSE streaming, WebSocket echo, shell_* cookie stripping, 404 unknown sites, and KasmVNC desktop coexistence through the portal. Fixed two production-only issues: Sprite edge overwrites `X-Forwarded-Host`/`X-Forwarded-Proto`, so Worker now sends `x-shell-external-host`/`x-shell-external-proto` and portal rewrites Host + X-Forwarded-* upstream; existing running services with `http_port` could not be updated in place, so portal install now stops/deletes/recreates conflicting services and dependents without `http_port` (with rollback on portal launch failure), and upgrades stale portal scripts via version marker.
- **Studio 2.0 polish (done 2026-12-17):** bundled 138 DESIGN.md design-system presets (`shell-ui/public/design-system-presets.json`, sourced from vustudio/opendesign with attribution) with searchable grouped preset picker in the style guide dialog; Drive artifact rename/delete icon actions with in-app dialogs; realtime artifact comment events over thread WS (`artifact.comment.created`/`updated`, persisted and replayed) + Web Push notification when a comment is added (excluding author) with Studio deep link; MCP artifact/comment tools (`list_artifacts`, `get_artifact`, `rename_artifact`, `delete_artifact`, `create_artifact_comment`, `update_artifact_comment`; 39 total) with CoS prompt update.
- **Mobile PWA status bar + SW v5 (done 2026-12-17):** `apple-mobile-web-app-status-bar-style` switched from `black-translucent` to `black` so standalone iOS content starts below the status bar/notch; SW cache bumped to `shell-pwa-v5` to purge stale assets/HTML.
- **Reusable copy-link thread invites (done 2026-12-18):** Invite dialog now creates and copies a reusable open link that joins one thread (no email input); `invites.kind` migration (`email` single-use email-bound vs `link` reusable until expiry/revoke), preview/accept support for any signed-in user on `link` invites, team pending list shows "Anyone with link", MCP `create_invite` accepts optional email. Email delivery remains deferred.
- **Audit viewer UI (done 2026-12-17):** shared `audit/service.ts` + `GET /api/shell/workspaces/:id/audit` (principal-only; cursor pagination, category/actor/thread filters, actor+thread joins, recursive redaction of secret/token/password keys) reused by MCP `list_audit_events`; Library → Activity category with filters, human-readable kind labels, expandable JSON, load more, and thread deep links. All events retained for now (no pruning).
- **First-class workspace management (done 2026-12-18):** principal-only create/rename/delete APIs + MCP (`create_workspace`, `delete_workspace`), switcher Manage menu (New workspace, Workspace settings), `/w/:id/settings` page with overview stats, inline rename, team overview (members/invites/seats), and guarded workspace delete with cascade cleanup (R2/D1/sprites, last-workspace guard). Workspace images: upload/remove in settings (R2 + `workspaces.image_*` migration 0012), versioned imageUrl, shown in switcher trigger and menu.
- **PWA auto-reload (done 2026-12-18):** per-build `/version.json` + `sw.js` cache placeholder injection (Vite plugin), version polling on focus/visibility/online/30s with reload loop guard, SW `updateViaCache: none` + `controllerchange` reload, dev SW registration disabled.
- **First-class projects + unified live mutations (done 2026-12-18):** shared HTTP/MCP services for projects (new project routes + sidebar New project / rename / delete UI), threads (PATCH/DELETE routes, create route refactored to service), invites (shared create/revoke + UI team live refresh), resources (CRUD routes + typed workspace events), workspaces (workspace.updated/deleted + account refresh). Realtime: workspace WS streams workspace/project/thread/resource/invite/team events; account WS streams `account.refresh`; thread WS streams persisted `thread.resources.updated`; snapshot synced from workspace thread.updated. Verified API + browser live updates without reload.
- **Thread system notices (done 2026-12-18):** new `system` message part + subtle no-author notice UI distinct from scheduled prompts; ThreadAgent internal `/system-messages` route persists/broadcasts notices; notices emitted for thread resource link/unlink/update/delete (incl. skills + workspace/sandbox links), workspace skill create/update/delete (skills route now shared resource service), invite create/revoke/accept, direct thread member add/remove, and workspace member removal. Verified live + persisted notices in open thread.

- **Durable approvals (done 2026-12-18):** pi-durable `beforeTool` approval gate for destructive/external CoS + thread tools using `app.approval` signal (args-bound key, memoized 24h deadline, sleep/wake, idempotent resolve). ThreadAgent `thread_approvals` persistence + snapshot merge, HTTP/WS resolve routes (principal-only, audit `approval.approved/denied`, duplicate idempotent, expiry/cancel handling), interactive Approve/Deny cards with risk + redacted args preview. Direct MCP destructive tools use MCP elicitation (`inputRequired.elicit`) for inline approval.

- **Approval polish (done 2026-12-19):** workspace approval policy (`destructive` vs `all` incl. shell/writes) migration + settings UI + `PATCH /workspaces/:id/approval-policy`; pending-approval Web Push to principal; approval expired/cancelled audit events + Activity labels; direct MCP destructive tools now use MCP `inputRequired` elicitation with redacted previews.
- **Resource detail/edit (done 2026-12-19):** principal-only `GET /workspaces/:id/resources/:id` detail with masked config for secret/vault; Library resource dialog for rename/config JSON edit/delete + thread link/unlink; verified edit/link/unlink/delete and secret masking in UI.
- **Sessions/devices (done 2026-12-19):** migration 0014 session metadata; `GET /sessions`, revoke-session, revoke-others APIs; Profile -> Devices & sessions dialog with device labels/current marker/revoke. Passkeys/WebAuthn deferred.
- **Thread view UX (done 2026-12-19):** minimal AI Elements thread styling — right-aligned muted user bubbles, borderless assistant/run/system content, inline per-message avatars for multiplayer identity, and trace-like borderless chain-of-thought/reasoning/tool/plan rows; topbar breadcrumbs beside the sidebar toggle with context toggle; thread invite/collaborators, Studio and permalink actions live in the thread context panel header and the separate thread header was removed; model selector moved into the composer footer as one icon-only dropdown combining model and thinking groups; messages grouped by local day, initial snapshot last 50 + lazy older pagination, virtualized timeline (`createVirtualizer`) with anchored prepend and markdown caches; 60 FPS / 24 rendered rows measured on 130-message thread.
- **Thread context overlay (done 2026-12-19):** thread context moved from a persistent desktop aside into a right-anchored overlay/dropdown below the topbar toggle (closed by default, resizable while open, dismissed by outside click/Escape/Close, Studio action closes it); `contextCollapsed` removed and `contextOpen` drives every viewport.
- **Thread context sections redesign (done 2026-12-19):** context now shows an unlabeled AI Elements Context usage card, Participants (collaborator access list with presence, `+` invite, `...` remove), Workspaces (linked runtime list with `+` link/create menu and `...` remove), Assets (thread Drive artifacts + live sites + linked resources, auto-populated, opening artifacts in Studio), conditional Schedules, Changed files and notes. Section counts, the panel title/subtitle, and the header Studio toggle were removed; the header now has a direct copy-thread-link icon and Close. Added principal-only `DELETE /api/shell/threads/:threadId/members/:userId`.
- **Studio comments polish + resizable Studio (done 2026-12-19):** Studio panel width is resizable/persisted (`engine/studio.ts`, `PanelResizer`, localStorage key `shell-studio-width`); viewport comment composer opens next to the clicked point on the preview with inline replies; preview HTML responses inject a scroll bridge script and pins use document-space anchors with live scroll metrics; active agent runs show thinking/progress status in the Studio comments panel and thread RunCard shimmer.
- **Studio comments drawer + floating cards (done 2026-12-19):** Studio comments panel is an overlay drawer (bottom-right of preview) with a minimize action that collapses to a floating `Comments` launcher pill; comment cards restyled as dark rounded bubbles with avatar/author/relative time/resolve check, highlighted `@mentions`, grouped reply counts, and inline reply composers; pins are clickable and selecting one minimizes the drawer to show a clamped floating comment card near the anchor (`StudioPreviewComment`, `groupCommentThreads`, `relativeCommentTime`).
- **Studio comment-to-agent loop (done 2026-12-19):** pin clicks always reopen the floating comment bubble (no toggle-off); new-comment and reply composers have a persisted `Send to Breezy` checkbox (`sendToAgent`), an `@Breezy` chip while auto-send is active, and support `@Breezy`/`@Claude` mentions (legacy `@Astra` accepted); server auto-tags untagged auto-sent comments with `@Breezy`, dispatches `comment-agent` to ThreadAgent, and posts live working progress then the final response as agent replies in the same comment thread (excluded from open-comment prompt injection).
- **Studio comments modal + toolbar menu (done 2026-12-19):** removed the bottom comments drawer/launcher in favor of a closeable `All comments` overlay on the right of the Studio viewport styled with thread typography/light rows (20px muted avatars, 13px author meta, 12px timestamps, 14px body, indented reply threads, muted selected row); added a shadcn comment-actions dropdown (comment+icon + chevron) with icon actions `Add comment`, `Comment pins`, `All comments N`, and `Resolve all comments`; added `Resolve all`, thinking-dot agent avatars/`Working…` replies, composer with mention chip, and an animated `Thinking…` preview pill with Stop.
- **Focused thread reply panel (done 2026-12-19):** `Reply` from a floating comment card opens a closeable single-thread `Comment thread` overlay with only that thread and its reply composer open (no All comments list); clicking the card's reply count opens the same single-thread overlay with replies expanded.
- **Studio comment visibility (done 2026-12-19)** — Resolved cards stay opaque. Clicking outside a card, thread, list, or composer clears the selection and keeps unsent text in this Studio session. Reply opens directly even with existing replies. Pins and floating cards disappear when a sticky or fixed preview header covers their anchors.
- **Studio comment targets (done 2026-12-19)** — New pins capture and display the selected element’s text. Breezy receives the original target and artifact version even on follow-up replies. Questions prompt explanations, and edits require a change request.
- **Studio artifact delivery (done 2026-12-19)** — The built-in `studio-artifacts` skill covers websites, decks and other HTML deliverables. A new publication opens Studio for the requester. Cards and preview links reopen the linked version. All artifact cards (including those without preview URLs) and markdown file attachment cards open Studio; markdown files are promoted on demand into commentable `doc` artifacts with HTML-rendered previews.
- **Studio comment resolution (done 2026-12-19)** — Resolving a thread removes its pin and closes its canvas card or focused view. All comments keeps the conversation and lets the user reopen it.
- **Speech-to-text dictation (done 2026-12-20):** low-resource devices use Cloudflare Workers AI `@cf/openai/whisper-large-v3-turbo` when the `AI` binding is available — native `MediaRecorder` compressed audio uploads to `POST /api/shell/speech/transcribe` (max 120 s, 8 MB) with Auto language detection by default and English/Russian overrides in the composer details menu; self-hosted ox-whisper WebSocket streaming remains fallback when `AI` is unavailable and `OXWHISPER_URL` is configured. Build/Plan mode moved into the same composer details menu.
- **Composer draft persistence (done 2026-12-27):** unsubmitted composer text is stored in `localStorage` per thread workspace + user + thread (`shell-composer-draft:<workspaceId>:<userId>:<threadId>`, `engine/composer-drafts.ts` `{ text, updatedAt }`) on every change and restored when a thread route opens/reloads or switches (shared threads restore once their snapshot names the thread workspace); same-thread Studio/artifact/board navigation keeps the draft, prefilled prompts are saved, send clears it, failed sends restore it (to the original thread), storage is bounded to 50 LRU drafts with quota retry, and drafts never leak across users or workspaces.
- **Artifact classification (done 2026-12-19)** — HTML artifacts are classified as `site`, `deck`, `doc`, `design`, `board`, `file`, or `other` via `publish_artifact` `kind` or title/path/HTML fallback, stored on artifacts and shown under those Drive filters; existing site rows are backfilled.
- **Next step:** verify both connectors end to end; passkey/WebAuthn login, audit retention, billing/quotas, and invite email delivery remain deferred.
- **Docs and changelog:** Vocs (`packages/docs`) builds full-static with `basePath: /docs`
  and is embedded into `packages/shell-ui/dist/docs` for production at
  `https://breezy.zsx.app/docs`. `/docs/changelog` uses Vocs `Changelog.github` and
  `::changelog` to render GitHub Releases; the deploy workflow publishes one release
  per deployment (`scripts/breezy-dev/release.mjs`) with generated release notes.
- **Local preview:** `bun run --filter @uikit/shell-ui dev` serves the real app on
  loopback port 5175 (proxying `/api` to `shell-api` on 8788). Local preview has
  a dev-only sign-in button; production is Google-only.
- **Production deploy:** `.github/workflows/deploy.yml` deploys `main` after CI
  succeeds (or via manual dispatch): publishes a GitHub release for the commit,
  builds `shell-ui` with `SHELL_BUILD_ID` set to the commit SHA, builds
  `packages/docs` with the generated changelog, embeds docs at `/docs`, applies
  remote D1 migrations, runs `wrangler deploy`, and smoke-tests the app,
  `/version.json`, `/docs/`, and `/docs/changelog/`.
  Requires repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
  Local equivalent: `bun run --filter @uikit/shell-api deploy`.
  Remote migrations: `bun run --filter @uikit/shell-api db:migrate`.
- **Checks:** lint, format, typecheck, tests, package coverage, shell-ui Vite
  build, and shell-api Wrangler dry-run build are green. Existing Jam packages
  are untouched.
- **Branch:** `feat/shell` is local-only; do not push unless the user asks.
- Do not create product code in `packages/board`, `packages/app`, or
  `packages/api` for Shell. Keep both new packages isolated from day one.

## Milestones

### M0 — Package scaffolds and tooling

Deliverables:

- `packages/shell-api/`: `package.json` (`@uikit/shell-api`), `tsconfig.json`,
  `wrangler.jsonc`, `src/index.ts`, `src/app.ts`, `src/env.ts`,
  `migrations/0001_init.sql`, test setup.
- `packages/shell-ui/`: `package.json` (`@uikit/shell-ui`), `tsconfig.json`,
  isolated `vite.config.ts` + `index.html` dev host, `src/index.ts`,
  `src/dev/main.tsx`, test setup.
- Root scripts/workspace integration if needed (Bun uses `workspaces` in
  `package.json`; add shell dev/test commands only when they don't break existing
  `bun run verify`/deploy). Existing package scripts and deploy stay untouched.
- Base lint/format/typecheck/tests for new packages follow repo rules:
  source ≤300 lines, functions ≤50 lines, complexity ≤8, pure `.ts` tested,
  no broad barrels, no new lint overrides.

Acceptance:

- `bun run lint`, `bun run format:check`, `bun run typecheck`, `bun run test`,
  `bun run build` stay green for the monorepo.
- `packages/shell-api` wrangler config uses isolated resource names; no Jam D1
  / R2 / DO bindings or imports.
- `packages/shell-ui` Vite dev page renders isolated shell placeholder.

### M1 — Contracts and pure engine foundations

Deliverables:

- `packages/shell-api/src/contracts/`: browser-safe Zod schemas/types for
  tenancy/user/workspace/thread/message parts/run events/WS frames/resources
  stubs; export `./contracts` from package.json with no Worker imports.
- `packages/shell-ui/src/shell/engine/`: pure `.ts` modules + tests for
  session/capabilities, workspace switching, inbox sorting/filtering, project
  grouping, message optimistic reconciliation, run event folding, reconnect
  cursor, permissions projection.
- Contract/event fixtures shared via fixture transport.

Acceptance:

- All pure engine modules have `node:assert/strict` unit tests.
- Principal vs member capabilities tested: CoS/Library/manage/create/invite
  hidden and denied for members; read-only rejects writes.
- Inbox ordering/summary derivation tested; message optimistic dedupe/out-of-
  order event reconciliation tested.

### M2 — shell-api foundations: auth, tenancy, D1, WorkspaceDO

Deliverables:

- D1 migration `0001_init.sql` matching [backend.md](backend.md) schema
  (users/sessions/accounts/account_members/workspaces/projects/threads/
  thread_members/invites/resources/thread_resource_links/computers/
  audit_events), with unique partial principal index.
- Isolated session auth + dev user + `GET /api/shell/me`.
- Tenancy/authz helpers and routes for:
  - principal workspace creation/list/home
  - member home limited to shared threads
  - project/thread list/create/update/delete (principal only)
  - thread invite create/accept (thread-scoped member invite)
- `WorkspaceDO` (presence + invalidation hub) using `agents/websockets` or DO
  WebSockets; Worker authz before forwarding.
- R2 prefix helpers `workspaces/{workspaceId}/...`; stubs only for uploads.
- Unit tests for authorization/invite rules; Worker route tests where practical.

Acceptance:

- Member requests to CoS/Library/workspace-admin endpoints return 403.
- Member `/me` lists only shared workspaces/threads; principal sees account
  workspaces and all threads.
- Invite accept creates/uses `account_members(member)` + `thread_members` and
  is idempotent.
- D1/R2/DO bindings isolated from Jam resources.

### M3 — shell-ui shell layout with fixture transport

Deliverables:

- `shell.ts`/`ShellApp.tsx` ui-sdk primitive composition; slots/render layer.
- Principal layout: workspace switcher, sidebar (Inbox, CoS, Library, projects,
  threads), thread main placeholder, context aside placeholder, invite stub.
- Member layout: workspace switcher limited to shared workspaces, Inbox +
  Shared-with-me threads; no CoS/Library/manage controls.
- Workspace switcher route scope/reset and state clearing.
- Thread rows with read-only indicator and avatar overflow `+N`.
- Fixture transport with deterministic principal/member/readout/read-only data
  and simulated streaming run.
- Plain CSS tokens/components; mobile drawer/sheet baseline.

Acceptance:

- Both principal and member views browsable in `shell-ui` dev with fixtures.
- Inbox/thread/read-only/avatar overflow render from pure engine outputs.
- No behavioral dependency on Radix/Tailwind/AI SDK/Chat SDK.
- Mobile layout usable at 390px/320px with 36px targets and 16px inputs.

### M4 — ThreadAgent + pi-durable multiplayer thread

Deliverables:

- `ThreadAgent` DO with SQLite tables (`thread_events`, `thread_messages`,
  `thread_runs`, `thread_meta`), `agents` `WebSockets`/`Lifecycle`,
  `PiHarness`/`pi-durable` Harness, DeepSeek model setup, hooks emitting
  run events, onWake alarm resume pattern.
- Browser HTTP/socket transport in `shell-ui/transport` (replace fixture
  progressively), optimistic send/reconcile, reconnect `after=seq`.
- Thread HTTP/WS routes with Worker authz + read-only enforcement; all
  participants get live run events; summary updates to D1 + WorkspaceDO.
- Mock or real agent provider run for local dev; read-only internal-import
  append path tested.

Acceptance:

- Multiple clients connected to one thread observe messages and run events live.
- Disconnect/reconnect resumes from `seq` without duplicates/gaps.
- Duplicate `clientMutationId` does not create duplicate messages/runs.
- Read-only thread rejects participant writes/runs at Worker and DO.
- D1 Inbox/thread summary updates after completion; live invalidation works.
- Crash/resume behavior exercised with a restarted DO/harness test if feasible.

### M5 — Invites, member experience, CoS entry, resource-link stub

Deliverables:

- Invite dialog/accept flow in shell-ui; member sign-in sees shared thread +
  Inbox only; principal sees invite state.
- Principal/member UI reflects server capabilities rather than local assumptions.
- CoS entry/thread principal-only (`CoSAgent` or shared runtime with COS
  namespace) with basic orchestration tools; approvals/audit events.
- Context aside resource-link contracts/stub: principal add/link stub, member
  read-only view of shared links; no real resource implementations yet.
- Thread header avatars/invite; read-only badge.

Acceptance:

- Principal can create a thread, invite a member, member sees only that thread
  and its shared context, contributes when editable.
- Member cannot access CoS/Library endpoints/UI.
- CoS actions respect principal scope, require approvals for destructive
  changes, and write audit events.
- Context links enforce principal-add/member-view-only.

### M6 — Library/resources foundation (deferred until reviewed)

- Resource registry/adapter interface in `shell-api` and `shell-ui`.
- Principal Library screens and management; no resource functionality leaks to
  members except thread-shared resources.
- First resource kinds (per future review) can implement adapters; Jam board
  adapter stays a boundary without importing board internals until approved.

### M7 — ComputerDO + Fly Sprites (later)

- Workspace-scoped Computer resources, Fly Sprite lifecycle, server-side
  secret injection, VNC ticket/proxy auth, thread link capability checks,
  audit, idle cleanup, isolation tests.
- Reference: existing [`packages/api/src/sprites.ts`](../../packages/api/src/sprites.ts)
  pattern, adapted/isolated in `shell-api/computers`.

### M8 — PWA (later)

- Manifest/icons/theme/install flow, service worker shell cache,
  workspace/user-scoped IndexedDB snapshots + outbox, reconnect/offline banner,
  Web Push hooks for inbox/replies; verify no cross-workspace cache leakage on
  logout/switch. No PWA work before contracts/API stabilize.

## Guardrails (do not violate)

1. **No team CoS / no member Library / no workspace-wide member access.** Only
   account principal has CoS, Library, workspace/account admin. Members are
   thread-scoped via `thread_members` and see only resources linked into shared
   threads.
2. **Read-only threads fully immutable** to participants/agents; only trusted
   internal import writes.
3. **Isolation:** no imports between new packages and `packages/board/app/api/
   api-client` in this phase. No Jam D1/R2/DO reuse.
4. **No core AI SDK/Chat SDK/`@cloudflare/ai-chat` runtime** unless a new
   recorded decision changes it. Keep custom HTTP+WebSocket shell transport
   and pi-durable/agents backend.
5. **UI stack:** `@ui-sdk/core`/`@ui-sdk/react` remain for state/composition
   primitives only; rendered controls and theme use source-owned shadcn Base
   (`base-nova`, Base UI + Tailwind v4) in `shell-ui`. Theme is native shadcn
   CSS variables (`:root` + `.dark`), no `@ui-sdk/core` CSS. No Radix runtime;
   AI Elements are source-copied compositions (see
   [ai-elements-roadmap.md](ai-elements-roadmap.md)).
6. **No secrets in prompts/messages/browser/logs**; secret injection only
   server-side. No client trust for identity/role; Worker authz + DO re-check.
7. **Data scoping:** all queries/DO IDs/R2 keys scoped by account/workspace;
   clear client state/PWA caches on workspace switch/logout.
8. **Module rules:** ≤300 lines/source file, ≤50 lines/function, complexity ≤8,
   pure `.ts` tested, stable facades only, no broad barrels, no new lint
   overrides, existing `bun run verify` green.

## Decision log

| Date       | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-15 | Library name; principal-only Library/CoS; resources deferred                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-15 | Packages `shell-ui` + `shell-api`; isolated Vite dev host in shell-ui; browser-safe contracts from shell-api/contracts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-15 | Tenancy: one account principal + members; membership role fields; members invited to individual threads only; no team CoS                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-15 | Read-only threads non-interactive but linkable as reference context                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-15 | UI: ui-sdk actual components styled with web.css + token overrides; AI Elements/shadcn references; no AI SDK/Chat SDK/ai-chat core                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-15 | Backend: Worker/Hono/D1/R2/DOs, WorkspaceDO/ThreadAgent/CoSAgent/ComputerDO, pi-durable + agents, custom WS protocol, Fly Sprites later                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-15 | PWA deferred; workspace-scoped cache isolation planned                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-15 | Docs set created (`docs/shell/*`) as durable compaction record                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-15 | M0/M1/M3 fixture slice implemented on local `feat/shell`: ui-sdk Shell primitive + fixture transport; pure engine tested; real API routes/DOs next                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-15 | UI refresh: use ui-sdk default component styling (`layer.css` + `web.css`) for everything; layout-only CSS on `--ui-*` tokens; light/dark/system color-scheme provider; Geist fonts + lucide icons; no Tailwind/Radix runtime                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-15 | Fixture demo adds Northwind Studio as a member-role workspace alongside the principal's Acme/Personal workspaces; UI derives capabilities per workspace role                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-19 | Adopted shadcn Base Sidebar (`base-nova`) with Tailwind v4 + Base UI in `shell-ui`; preserved shell logic/tokens and width resizing                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-19 | Ported all currently applicable shadcn Base components (Button/Input/Textarea/Dialog/DropdownMenu/Select/Checkbox/Field/Collapsible/ScrollArea/Avatar/Tooltip/Separator + Sidebar/Sheet/AlertDialog/Badge/Spinner/Empty/Kbd/Skeleton) and migrated shell call sites; ui-sdk now only state/primitives                                                                                                                                                                                                                                                                                                    |
| 2026-12-19 | AI Elements adoption roadmap recorded in `docs/shell/ai-elements-roadmap.md` (M1 chat vocabulary through M3 introspection, guardrails preserved)                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-19 | AI Elements M1.1/M1.2/M2.1/M2.2 complete: Suggestion/Confirmation/Reasoning/CoT/Tool/Terminal, Message/PromptInput, Sources/InlineCitation (web_search/web_fetch structured sources), Context token usage                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-19 | AI Elements M1.1 landed: Suggestion, Confirmation, Reasoning, Chain of Thought, Tool and Terminal integrated with existing thread/approval contracts; Chat/Message/Prompt Input remain M1.2                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-19 | AI Elements M1.2 landed: Message primitives and PromptInput subset wired into thread messages/composer; provider-independent adaptations preserve virtualization, widgets, uploads and mobile keyboard behavior; Conversation/Chat remain deferred                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-19 | AI Elements M2.2 landed: run token usage captured from pi-ai assistant usage, persisted optionally on runs, broadcast live, and rendered with AI Elements Context in the context panel                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-19 | AI Elements M2.3 landed: workspace/thread model + thinking-level settings persisted, ThreadAgent configures per-run model, header Model Selector and workspace default controls added with audit/events                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-19 | AI Elements M2.4 landed: persistent thread plans with principal-gated propose_plan approval, update_plan_step progress, plan.updated events/audit, and AI Elements Plan/Task/Queue UI                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-19 | AI Elements M2.5 landed: context-aware empty-thread starters and CoS follow-up suggestions submit directly through the existing message route; M2 milestone complete                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-19 | AI Elements M3.1 landed: sandbox changed-file metadata, principal file-read endpoint, File Tree context section grouped by run with preview/download, and tests                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-19 | Studio uses one active comment view. The preview bridge consumes a dismissal click while preserving scrolling. A transparent button handles previews without bridge support.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-19 | The preview measures fixed and sticky bars at its top edge while scrolled. Studio uses that height for pin visibility and card placement. Outside clicks in the surrounding app dismiss the active comment surface.                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-19 | Use the agent’s published artifact message and requester ID to open Studio once in the active thread. Preview links select a version through the router.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-19 | Studio groups replies before filtering canvas pins by root status. It applies the saved comment as soon as the update succeeds and refreshes the artifact in the background.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-19 | Capture preview text and selector at placement in the existing anchor JSON. Preserve the root target for replies. Treat other open comments as context and request clarification for ambiguous pins.                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-19 | AI Elements M3.3 landed: Test Results parser (vitest/pytest/node:test), structured sandbox_exec result card with Raw output fallback, and parser tests                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-19 | Theme migration: dropped `@ui-sdk/core` CSS imports; native shadcn `:root`/`.dark` theme tokens in `tailwind-theme.css`; shell CSS renamed from `--ui-*` aliases to shadcn/shell tokens; Geist font vars moved into Tailwind theme                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-19 | AI Elements M3.4 landed: Stack Trace parser (V8/Python/sandbox envelope), structured sandbox_exec error card with copy/expand/raw fallback, and parser tests                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-19 | Renamed sidebar-level workspaces to Accounts across UI routes (`/a/:accountId`, legacy `/w` redirect), components, pages, state actions and copy; Library Workspaces remain the true sandboxes. Backend D1/API identifiers still use workspace internally.                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-19 | Projects gained persisted appearance (`glyph` from a Lucide icon set, `color` from theme palette tokens; migration 0018 + MCP create/update support), editable in New/Edit project dialogs and shown in sidebar rows. Sidebar now uses shadcn `collapsible="icon"` per sidebar-07, keeping a narrow icon rail with nav/account/profile icons.                                                                                                                                                                                                                                                            |
| 2026-12-19 | Topbar shows breadcrumbs beside the sidebar toggle (`workspace / project / thread` on threads; `workspace / section` elsewhere) with the context toggle on thread routes. Collaborator invite, permalink copy, and Studio toggle moved into the thread context panel header; the separate thread header row was removed.                                                                                                                                                                                                                                                                                 |
| 2026-12-19 | Model selector moved from the topbar into the composer footer as a single icon-only shadcn Base dropdown menu combining model and thinking groups, matching `ai-elements/base/model-selector`.                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-19 | Thread UI stripped back to the minimal shadcn AI Elements composition: borderless assistant/run/system content, right-aligned muted user bubbles, inline per-message avatars, and trace-like chain-of-thought/reasoning/tool/plan rows. Agent markdown responses render inline without preview/download toolbar icons; markdown file attachments keep View/Download. Thread typography consolidated onto `--shell-thread-*` tokens (14px body, 13px dense, 12px captions, 16px primary icons, 8px rhythm, 24px nested indentation).                                                                      |
| 2026-12-19 | Thread context changed from a persistent desktop aside to a right-anchored overlay/dropdown below the topbar toggle (closed by default, outside-click/Escape/Close dismissal, resizable while open); `contextCollapsed` removed and `contextOpen` now drives every viewport.                                                                                                                                                                                                                                                                                                                             |
| 2026-12-19 | Thread context sections redesigned: Stats (AI Elements Context), Participants (remove menu + add plus), Workspaces (linked runtime remove menu + add/link plus menu), Assets (Drive artifacts + live sites + linked resources), conditional Schedules, changed files. Added `DELETE /threads/:threadId/members/:userId`; invite moved from header to Participants plus.                                                                                                                                                                                                                                  |
| 2026-12-19 | Thread context chrome minimized: removed header title/subtitle, section counts and stats heading/window label; header is direct copy-thread-link + Close; Studio icon removed from context header because Assets rows open Studio.                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-19 | Thread context panel auto-sizes to content up to the viewport bottom and scrolls internally; context dropdowns use fixed side-none collision handling so they stay under their trigger and clamp/scroll to available space.                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-19 | Studio panel unified to a single 52px topbar matching the thread topbar (50px mobile): version/device/comment/open/close inline; removed title, artifact dropdown, header refresh, manual preview reload, separate toolbar row, and style-guide icon. Project DESIGN.md moved to Library Style guides plus thread context Assets when present; added `GET /workspaces/:id/style-guides`.                                                                                                                                                                                                                 |
| 2026-12-19 | Sidebar thread rows replaced participant count with live status: spinner when Breezy is working, orange dot for pending approval/elicitation, blue dot for unread Breezy replies. Added migration 0020 `threads.agent_status`; ThreadAgent derives status from active runs + pending approvals, updates D1, and broadcasts `thread.updated`; unread derived from `lastAuthorName` + `inbox_reads`.                                                                                                                                                                                                       |
| 2026-12-19 | Private setup threads use structured drafts and tool-free writing help. Onboarding stores setup records privately per user/workspace with revision checks and 30-day draft expiry. Company guides are built from a public website URL (captured server-side with SSRF/host guards, sanitized metadata, and a generated brand guidelines + component library DESIGN.md; manual fallback when unavailable), resolve as project override then workspace fallback, and instruct Breezy/Studio generation. Private profiles only enter the principal's CoS prompt. See [onboarding spec](onboarding-spec.md). |
| 2026-12-19 | Explicit inbox opens mark through the selected timestamp. Other thread navigation keeps the timeline visibility check.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-20 | Google Workspace connector lives in `packages/connect` and uses a separate OAuth client using non-sensitive scopes plus sensitive `gmail.send`: `gmail.labels`, `gmail.send`, `calendar.app.created`, `calendar.events.public.readonly`, `drive.file`, `meetings.space.settings`, plus `openid`, userinfo email/profile. Contacts, Gmail message reading/drafts, primary calendar, whole-Drive access, and Meet recordings/metadata are unavailable by design; app-created calendars are tracked in D1 because Calendar cannot enumerate them with the non-sensitive scope.                              |
| 2026-12-19 | Model image attachments are inlined as base64 again instead of `/api/public/files` signed URLs: DeepSeek's server-side fetch of `breezy.zsx.app` was flaky across turns. Removed the public-file route, `renew_download_url`, `download_url` columns (migration 0015), and related docs/tests.                                                                                                                                                                                                                                                                                                           |
| 2026-12-20 | Keep setup optional in the sidebar, persist each user’s visibility and skips, and derive checks from authorized product data. A saved company guide counts toward setup. Email placeholders do not. Invited teammates go directly to shared work.                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-20 | Adapted the v1 brand skill for onboarding and Studio. Keep the owner-approved DESIGN.md as the source of tokens, CSS and HTML examples. Generate downloads from the current revision.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-20 | Onboarding v2 stores only per-user/workspace checklist preferences (`hidden`, `collapsed`, skipped actions) server-side; action checks derive from live projects, eligible threads, company guide and invite signals. Pending actions reuse existing dialogs/settings; Studio brand setup shares the same company guide editor.                                                                                                                                                                                                                                                                          |

| 2026-12-21 | Microsoft 365 connector uses a separate multitenant Microsoft identity app (`common` tenant) with delegated Graph scopes `openid`, `profile`, `email`, `offline_access`, `User.Read`, `Mail.ReadWrite`, `Mail.Send`, `Calendars.ReadWrite`, `Files.ReadWrite`. It covers the signed-in user's mailbox/drafts/calendars/OneDrive only; shared mailboxes, other users' drives, SharePoint site-wide access, Contacts, and Teams chat are excluded. Word docs are created/read as minimal `.docx` using `fflate`; tokens use account AAD `microsoft-connect:{accountId}`. |
| 2026-12-27 | Maintainer mode is a normal SDLC workflow, not self-hosting: one `breezy-dev` sandbox, one git worktree/branch per task, per-worktree ports/env and isolated Cloudflare preview Worker + D1. No Pi Roam-style plugin hot reload or runtime self-modification. Preview uses dev login; cleanup via winddown and GitHub Actions on PR close. |
| 2026-12-27 | Production deploy runs in GitHub Actions (`.github/workflows/deploy.yml`) after CI succeeds on `main`: publishes a GitHub release (`scripts/breezy-dev/release.mjs`), builds `shell-ui` with `SHELL_BUILD_ID`, builds Vocs docs full-static at `/docs`, embeds docs into Worker assets, applies remote D1 migrations, deploys Worker, smoke-tests health/version/docs/changelog. Changelog uses Vocs `Changelog.github` (`::changelog`) backed by GitHub Releases; no manual changelog file. |
| 2026-12-27 | User-visible PR changes require a GitHub Pull Request Artifact with before/after screenshots or a short screen recording plus verification notes; non-visual changes require a verification artifact with test/smoke results. The human maintainer checks the Artifacts tab and current head commit association before approving. |
| 2026-12-27 | PR review/approval is a human SDLC step: the builder opens the PR and asks Vladimir or Jonah to review and approve in the thread/PR; there is no automated reviewer agent or GitHub PR webhook. Merge is rebase-only after CI and explicit maintainer approval. |
| 2026-12-27 | CI split into parallel `static`, `unit`, `coverage`, `build-app` and `build-docs` jobs with a single `test:ci` run per package (no duplicate test + coverage), Turbo cache restored/saved via Actions cache (docs excluded from cache, `SHELL_BUILD_ID` hashed), and main `build-docs` publishes the release before docs build and uploads `docs-dist` + release metadata while `build-app` uploads `shell-ui-dist`. Deploy reuses those artifacts on `workflow_run`; manual deploy still builds. |
| 2026-12-27 | Full package-manager migration to Bun 1.5: `bun.lock` + `workspaces` + `trustedDependencies`, scripts/CI/sandbox/scaffold/preview use Bun, `pnpm-lock.yaml` and `pnpm-workspace.yaml` removed. CI runs on Blacksmith 2 vCPU with `setup-bun`, no pnpm cache; Bun install measured 2.5s cold in CI. |
| 2026-12-27 | Sandbox init installs `gh >= 2.105.0` and agents wait on PR events with `gh event listen` (`check_suite.status.changed.v1`, `review.submitted.v1`, `state.changed.v1`) plus bounded `--timeout`, reading current PR state after attach/event; bounded `gh pr checks`/`gh pr view` are fallback when Event Streams is unavailable. |
| 2026-12-27 | Account switcher lists only workspaces where the user is principal; member workspaces are not switchable accounts and render in the sidebar "Shared with you" group (collapsible workspace rows + nested read-only shared threads, no role labels). |
| 2026-12-27 | Opening a shared thread keeps the active account: route stays `/a/:activeAccountId/threads/:threadId`, and thread-scoped UI capabilities derive from the thread workspace role (`capabilitiesForThread`). |
| 2026-12-27 | Unsubmitted composer text is persisted in `localStorage` per thread workspace + user + thread (`shell-composer-draft:<workspaceId>:<userId>:<threadId>`, 50-draft LRU bound), restored on reload/thread switch, kept across same-thread Studio navigation, and cleared on send. |
| 2026-12-27 | Command palette excludes member workspaces from account switching and searches shared threads loaded from member workspaces; custom `palette-search` ranking orders direct title matches over fuzzy title matches over metadata/content matches, and orders groups by their best result (cmdk filtering disabled). |

## Open / deferred decisions

- CoS scope: workspace-scoped per principal initially (default); may become
  account-wide later.
- Billing/quotas details and account transfer flow.
- Google OAuth/passkeys timeline in shell auth (dev user first; isolated
  session/cookie design fixed).
- Library/resource kinds and Jam board embed adapter design (deferred).
- Billing/plan quotas/rate limits.
- PWA timing.

## Verification / handoff checklist after compaction

1. Read `docs/shell/README.md`, `architecture.md`, and relevant doc/plan section.
2. Check `git log -5 --oneline` and `git status` for actual implemented state;
   update **Status** above when a milestone completes.
3. For code changes, run:
   ```bash
   bun run lint
   bun run format:check
   bun run typecheck
   bun run test
   bun run build
   ```
   Also run package tests/coverage as they are added.
4. Record any architecture/decision change in `architecture.md` and this plan;
   do not let decisions live only in chat.
5. Keep the existing Jam board working; no JS/CSS/layout regressions in
   `https://jam.zsx.app` (deploy only when changes touch existing packages).
