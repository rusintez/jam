# Shell Studio, Drive, Comments, Preview, and Plan Mode — Product/Technical Spec (Draft)

> Status: **Draft wishlist spec**, written 2026-12-16 to preserve intent across context compaction.
> Source: user wishlist ("Backport studio + comments feature", Drive tab, Studio 2.0, preview panel, local hosting of preview sites + comments, plan mode).
> Scope: `packages/shell-ui` + `packages/shell-api` only. Do not import Jam packages or reuse Jam bindings; isolate/backport code into Shell packages.

## 1. Raw wishlist captured verbatim

- Backport studio + comments feature
- "Drive" tab: users can see all the artifacts that Breezy created in threads they are in
  - Principals get global view of all artifacts across all threads
- Studio 2.0
  - Base case: generate the site off the bat and allow comments on the viewport
  - Stretch goal: Infinite canvas with artboards (lower prio)
  - Ppts, docs, spreadsheets (lower prio)
  - Style guides as a native primitive: per project, set a style guide; if not available, then help user create one
  - Audit and import curated skills from studio
  - Studio should show up on the right viewport
- Preview panel browser on the right
- Local hosting of preview websites + comments
- Plan mode

## 2. Current Shell foundation this builds on

Already implemented and deployed at `https://breezy.zsx.app`:

- Real Google OAuth, accounts/workspaces, thread invites/acceptance, principal/member roles.
- Threads + CoS thread per workspace; DeepSeek streaming agent via pi-durable `PiHarness`; 200 tool rounds/turn.
- Workspace sandboxes (provider hidden behind sandbox client), Library page, sandbox create/link/exec/read/write/list.
- Thread file attachments: R2 storage, user upload via composer, agent `attach_file` tool, download cards (`thread_files`).
- MCP server `/api/mcp` with 28 workspace/thread/resource tools + resources; personal bearer tokens created in Library → Agent access; CoS has same workspace tools. Principal/member permission parity + `audit_events`.
- PWA manifest/icons/service worker offline shell + Web Push notifications for agent replies (VAPID secrets, `push_subscriptions`, profile-menu Enable/Test/Turn off; iOS requires Add to Home Screen).
- Workspace `thread.updated` / `inbox.updated` / `thread.deleted` events over WS; thread deep-link `/?workspace=…&thread=…`; auto stick-to-bottom timeline; single active RunCard with stale-run reconciliation.
- Stack: Cloudflare Worker + Hono + D1 + R2 + Durable Objects (`WorkspaceDO`, `ThreadAgent`, `CoSAgent`, `ComputerDO`) + `agents` 0.35.1 + `@earendil-works/pi-durable` 1.8.0; UI ui-sdk default styling/tokens, Geist, lucide.

Existing schema anchors: `users`, `accounts`, `account_members`, `workspaces`, `projects`, `threads`, `thread_members`, `invites`, `resources`, `thread_resource_links`, `computers`, `audit_events`, `mcp_tokens`, `thread_files`, `push_subscriptions`.

## 3. Workstreams and requirements

### A. Backport Studio + comments feature

**Goal:** Bring the existing Studio + comments capability into Shell as first-class artifacts/comments on threads, with clean Shell APIs and isolation from Jam.

- **A1. Locate and port Studio source**
  - Identify the source Studio implementation (expected in existing Jam/Breezy codebase; confirm exact paths/commit before implementation — open question).
  - Port renderer/editor/artifact UI into `packages/shell-ui`; adapt to ui-sdk, theme tokens, Shell routing/state/transport.
  - Replace Jam data/bindings with Shell tenant/workspace/thread APIs.
  - Preserve Shell constraints: no Tailwind/Radix runtime additions, no Jam imports, strict lint/typecheck/coverage.
- **A2. Artifact model**
  - New `artifacts` table: `id`, `workspace_id`, `project_id?`, `thread_id`, `kind` (`site|doc|design|file|board|...`), `title`, `source` metadata (sandbox path / R2 key), `current_version_id`, `created_by`, `created_at`, `updated_at`, `status`.
  - `artifact_versions` (or version history in R2): snapshot per generation/update (manifest, entry HTML, assets, checksum), so comments anchor to a version and rollback/preview works.
  - Links between artifacts and messages/resources; artifacts visible via thread access.
  - Reuse R2 `BUCKET` for artifact snapshots/files; sandbox remains build environment.
- **A3. Comments**
  - Threaded comments on an artifact/version; anchors for viewport (DOM selector + optional bounding-box fallback) and generic artifacts (text/point/region).
  - Comment fields: `id`, `artifact_id`, `version_id?`, `thread_id`, `workspace_id`, `parent_id?`, `author_user_id`, `body`, `anchor_json`, `status` (`open|resolved`), `created_at`, `updated_at`.
  - Replies, resolve/reopen, edits? (decide), mentions (`@user`), author avatar/timestamp.
  - Realtime sync over workspace/thread WS (new artifact/comment events validated by zod).
  - Permissions mirror artifact access: principal sees workspace/project artifacts; member only artifacts attached to threads they belong to; author/principal can resolve/delete per policy.
  - Push notification for comment replies/mentions via existing Web Push service (reuse `notifyThreadReply` patterns; new payload URL deep-links artifact/thread).
  - Audit `comment.created` / `comment.resolved` etc.
- **A4. MCP surface**
  - Resources: artifact metadata/content/version; comments list.
  - Tools: `list_artifacts`, `get_artifact`, `create_artifact_comment`, `reply_comment`, `resolve_comment`, `list_artifact_comments` (chief/agent can triage comments).
  - Same principal/member permission parity and audit logging as existing workspace service.

**Acceptance**

- Ported Studio opens an artifact inside Shell with ui-sdk styling and no Jam imports.
- Comments persist, sync live, respect thread/member permissions, and work with push notifications + MCP.
- Artifact versions allow comments/preview against a known snapshot.

### B. Drive tab

**Goal:** A Drive view for every artifact created by agents (Breezy/Astra) in threads the user can access.

- **B1. Navigation/UI**
  - New sidebar nav item **Drive** (accessible to principal and member; contents scoped by role).
  - Principal view: all artifacts across all workspace threads/projects; filters by project, thread, creator, kind, date; search.
  - Member view: only artifacts in threads they can access.
  - Cards: thumbnail/preview, title, kind, source thread, creator, updated time, comment count.
  - Actions: open in Studio/preview, jump to thread, download/export, rename/delete (principal or per policy).
  - Empty/loading/error states; mobile responsive; deep-links.
- **B2. API/data**
  - `GET /api/shell/workspaces/:workspaceId/artifacts` with scoping + filters/search/pagination; principal global, member shared threads only.
  - `GET /api/shell/artifacts/:artifactId`; artifact metadata, versions, preview URL, comment count.
  - Drive entries derive from `artifacts` rows (avoid duplicates vs messages/resources); cleanup when threads/artifacts deleted.
  - Events: `artifact.created/updated/deleted` on workspace WS for live Drive updates.
- **B3. MCP**
  - Tools/resources for listing/searching Drive artifacts and opening metadata.
  - CoS can spring-clean Drive (delete/rename/retag) with audit events; comment awareness.

**Acceptance**

- Principal sees every artifact across workspace; member sees only artifacts from threads they are in.
- Filters/search work; opening card goes to Studio/preview; permissions enforced server-side.

### C. Studio 2.0

**Base case (must):**

- Prompt → agent generates a working site off the bat (site scaffold in sandbox, preview served, artifact + version created).
- Studio appears in the **right viewport/panel** next to the thread conversation.
- Embedded live site viewport with refresh, responsive width/device presets, open external.
- **Viewport comments:** click/inspect an element/region → pin comment → comment thread; comments overlay on viewport; comment list synced.
- Agent receives viewport comments (via comment tools/MCP/thread context), updates site, creates new artifact version, preview refreshes; comments can be resolved.
- Version history/rollback basics; preview stays isolated from Shell auth/cookies.
- To make base case work with existing tool-using builder: give agent site artifact/preview tools (e.g. create/update artifact version, publish preview, read comments) and ensure comments can be attached to the thread/message.

**Style guides (native primitive):**

- Per-project style guide resource: colors/tokens, typography, spacing/radius, tone/voice, components/patterns, do/don't.
- Project setting selects active style guide; Studio/site generation uses it.
- If project has no style guide, agent offers to create one from brief/existing artifact; editable UI in Studio/Drive/project context.
- Store as project-scoped resource/table; versioned; can be shared/linked; MCP tools to read/update style guide.

**Skills:**

- Audit existing curated Studio skills in the repo/source; identify reusable skill definitions.
- Import/register selected skills into Shell workspace/project scope with permissions/visibility.
- Agent uses skills for generation/critique; maybe Library-visible; skill audit doc + provenance.

**Stretch (lower priority, later):**

- Infinite canvas with multiple artboards (pan/zoom, artboard selection, per-artboard comments/preview).
- Presentations, docs, spreadsheets artifact editors.
- Multi-page site/navigation and reusable components.

**Acceptance (base):**

- One prompt yields a viewable site artifact in right-side Studio viewport.
- Viewport comments can be placed, viewed, sent to agent, addressed, and resolved; new version previews.
- Project style guide optional; agent helps create/apply it.

### D. Preview panel browser (right side)

- Right-side embedded browser panel for site/artifact previews, usable from threads, Studio, and Drive.
- Toolbar: URL/route display, reload, open in new tab, viewport width/device presets (mobile/tablet/desktop), optional screenshot.
- Preview served from local preview host/proxy; never reuses Shell session cookies inside generated site.
- Isolated origin/path and CSP/sandboxing considerations; generated HTML cannot access Shell API credentials.
- Sync with artifact version/comments overlay.

**Acceptance**

- Preview loads current artifact version in right panel, refreshes after agent updates, doesn't leak Shell session/auth, responsive presets work.

### E. Local hosting of preview websites + comments

- Preview host route/proxy in Worker (e.g. `/api/preview/...` or dedicated worker route/subdomain) serving static build output from sandbox artifact snapshot or R2.
- Stable preview URL per artifact/version; cold sandbox fallback to latest stored snapshot; cache headers; cleanup old versions.
- Generated sites served without Shell cookies; safe headers; handle SPA/hash routes and relative assets.
- Viewport comment layers anchor to DOM selectors/coordinates; version-aware anchors survive minor updates or become orphaned/resolvable.
- Preview comment creation/listing server-side; realtime events; notifications.
- Optional local dev preview support for generated sites; offline/PWA interplay.
- Security: sandboxed iframe if embedding; prevent generated content from calling Shell APIs; validate origins/paths.

**Acceptance**

- Generated site is immediately reachable at a stable preview URL from Studio/preview panel without manual steps.
- Comments saved against artifact/version and shown as overlay; old preview cleanup works.

### F. Plan mode

- Composer/thread mode toggle: **Plan** vs **Build** (persist mode per thread/user preference).
- In Plan mode, agent must produce a structured plan before changing files/artifacts:
  - Goal/understanding, steps with artifact/file scope, risks, open questions, estimated changes.
  - Plan presented as a special message/artifact (e.g. `plan` message part or artifact kind) with actions: Approve, Edit, Reject, Execute.
- On approve/execute, transition to Build mode (or tool-authorized build run) and execute against plan; link resulting artifacts.
- Persist plan version/status; show plan history; audit changes.
- Optional approval policy for risky plan steps/actions.
- Works with Studio/site generation and general threads/CoS; MCP/agent tools respect plan mode (don't mutate before approval unless read-only).

**Acceptance**

- Toggling Plan mode makes agent return an actionable plan instead of mutating workspace.
- User can approve/execute and see resulting artifacts tied to plan; plan survives reload; permissions enforced.

## 4. Suggested sequencing

1. **A1–A3 Studio port + artifact model + comments** (foundation for Drive/Studio 2.0/preview comments).
2. **B Drive tab** (expose artifacts; API scoping + MCP).
3. **E preview hosting + D right-side preview panel** (needed for viewport comments).
4. **C Studio 2.0 base** (generate site → right viewport → viewport comments loop).
5. **F Plan mode** (agent workflow + plan approval; can be parallel after A/B).
6. **C style guides + skills audit/import**.
7. **C stretch** (infinite canvas/artboards, docs/sheets/slides).

Dependencies: Drive depends on artifacts; Studio 2.0 viewport comments depend on preview hosting + comments; style guide depends on project-scoped resource storage; skills import depends on audit of existing Studio source.

## 5. Open questions / decisions needed before implementation

- **Studio source:** exact path/repo/commit for "studio + comments feature" to backport; whether port is copy/adapt or new implementation from existing architecture; what parts of Jam studio are reusable safely under isolation rules.
- **Preview origin:** same origin under `/preview/...` vs separate subdomain/Worker for isolation; Cookie/CSP strategy.
- **Artifact storage:** snapshot R2 layout vs live sandbox references; how versions are created/retained/how rollback works.
- **Comment anchors:** DOM selector strategy for generated sites vs coordinate fallback; behavior when agent changes DOM/version.
- **Style guide format:** schema/location (project resource vs dedicated table); default templates; how agent creates one.
- **Skills source/security:** curated skill format, trust/provenance, workspace vs project scope, import audit.
- **Plan mode scope:** which mutations require plan approval; how it interacts with existing approvals (not yet built) and CoS/MCP tools.
- **Drive deletion semantics:** deleting artifact vs sandbox file; effects on comments/versions/threads.
- **Persistence/cost:** preview cache, version retention, notification volume for comments.

## 6. Non-goals / guardrails for this spec

- Do not import Jam packages or reuse Jam bindings in Shell packages.
- Keep ui-sdk default styling/components; no Tailwind/Radix runtime additions.
- Keep principal/member permission parity across UI, API, MCP, comments, notifications.
- All mutations write `audit_events`; respect existing 15 MB attachment/R2 patterns and D1 migrations discipline.
- Keep deployed PWA notification flow working; new comment/artifact notifications reuse it.
