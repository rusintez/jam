# Breezy Dev: maintainer workflow

Breezy is developed by maintainers chatting with Breezy in a dedicated thread, using one
long-lived `breezy-dev` sandbox and one git worktree per task. This is normal SDLC
tooling (git, gh, Linear, wrangler, CI), not a self-modifying runtime: Breezy's Worker
never loads changed source or deploys itself.

## Current workspace setup

- Workspace: `ZSX` (`ws-fa0a57f2-d7ec-42c6-a90c-10874af8036a`)
- Project: `breezy-dev` (`prj-64589f9f-9405-4a28-843f-460dbd3802b6`)
- Sandbox: `breezy-dev` (`sb-fa686048`, sprite
  `shell-ws-fa0a57f2-d7ec-42c6-a90c-10874af8036a-sb-fa686048`)
- Threads, both with Vladimir (`rusintez@gmail.com`) and Jonathan
  (`nhjlau@gmail.com`) as members and both linked to the `breezy-dev` sandbox:
  - Vladimir: `t-f4d0b89c-12a9-464d-903f-ef928fa71507`
  - Jonah: `t-9df9a364-0cf9-4b04-83fb-98a74163185e`

Open them at `https://breezy.zsx.app/w/ws-fa0a57f2-d7ec-42c6-a90c-10874af8036a/threads/<thread-id>`.

The sandbox is initialized with `/workspace/repo` cloned at `main`, Bun, gh, linear
and wrangler installed, `GH_TOKEN` (currently Vladimir's GitHub OAuth token) and
`LINEAR_API_KEY` configured, and local dev secrets copied into
`/workspace/breezy-dev/secrets.env`. `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
are configured in that file and as GitHub repository secrets for preview
create/deploy/cleanup and the production Deploy workflow (user API token
`breezy-ci-deploy-2`, expires 2027-12-27; account `runcible` plus `zsx.app` zone:
Account Settings Read, D1 Read/Write, Workers R2 Storage Read/Write, Workers
Scripts Read/Write, Workers Routes Read/Write, Zone Read). Skill
`breezy-dev-maintainer` (`res-a0a87e39-3797-47fc-8459-7cc957ed014b`) is linked into
both threads with the workflow instructions.

## Sandbox layout

The sandbox is a shared maintainer box; only the two maintainer threads above link
it. Do not link it into normal member threads.

```text
/workspace/repo                    primary clone of brzy-dev/v5 (branch main)
/workspace/breezy-dev/secrets.env  shared credentials and dev secrets (0600)
/workspace/breezy-dev/worktrees/   one git worktree per task (created by scaffold)
```

Expected entries in `/workspace/breezy-dev/secrets.env`:

- `GH_TOKEN` — GitHub token that can push branches and open PRs in `brzy-dev/v5`
- `LINEAR_API_KEY` — Linear API key (the `linear` CLI config is also in
  `~/.config/linear-cli/config.json`)
- `CLOUDFLARE_API_TOKEN` — Cloudflare API token with Workers Scripts and D1 edit
  (plus R2 bucket create for the shared preview bucket); add to repo secrets too
  for `.github/workflows/breezy-dev-cleanup.yml`
- `CLOUDFLARE_ACCOUNT_ID` (`ec96c85e8eae01bdf4c37e6ce90a7cce`)
- Optional dev vars used in local `.dev.vars` and previews: `DEEPSEEK_API_KEY`,
  `DEEPSEEK_MODEL`, `SPRITES_TOKEN`, `VAPID_*`, `GOOGLE_*`, `MICROSOFT_CONNECT_*`.

Use dedicated automation credentials rather than personal logins once the MVP is
proven; a token in the shared sandbox is readable by both maintainers' agents.

Run `scripts/breezy-dev/init-sandbox.sh` inside the sandbox once (idempotent):
it installs Bun/linear, configures gh/git, clones the repo to `/workspace/repo` and
runs `bun install`.

## Scaffold a task

Run from the sandbox repo or any worktree of it:

```bash
bun run breezy:scaffold fix-login --issue ENG-123
```

The scaffold script:

1. fetches the repo default remote (`v5` or `origin`; auto-detected as the remote
   pointing at `brzy-dev/v5`) and creates branch `breezy/<slug>` from
   `<remote>/main` (override with `--base`, `--branch`, `--remote`);
2. creates a git worktree at `/workspace/breezy-dev/worktrees/<slug>`;
3. allocates a free port slot (API `8788 + slot*10`, UI `5175 + slot*10`) and writes:
   - `packages/shell-api/.dev.vars` with worktree-local origins and shared secrets;
   - `packages/shell-ui/.env.local` with `SHELL_API_ORIGIN` and `SHELL_UI_PORT`;
   - `.breezy-dev/task.json` (task metadata, ports, preview resources);
   - `.breezy-dev/env.sh` (exports the above and sources `secrets.env`);
4. installs dependencies and applies local D1 migrations (skip with `--no-install`
   or `--no-migrate`);
5. unless `--no-preview`, creates an isolated Cloudflare preview environment:
   - Worker `breezy-<slug>` (workers.dev URL);
   - D1 database `breezy-<slug>`, migrated from the worktree's migrations;
   - shared R2 bucket `breezy-dev-preview-assets`;
   - writes `packages/shell-api/wrangler.preview.jsonc` (gitignored).

Preview creation needs Cloudflare credentials before the worktree is created; use
`--no-preview` for a local-only worktree.

After scaffold:

```bash
cd /workspace/breezy-dev/worktrees/<slug>
source .breezy-dev/env.sh
bun run --filter @uikit/shell-api dev    # API on $SHELL_API_PORT
bun run --filter @uikit/shell-ui dev     # UI on $SHELL_UI_PORT, proxying to API
```

Local dev has the dev-login endpoint; `shell-api` serves assets only in
`production`/`preview`, so run Vite for the UI locally.

## Preview deploy

From the worktree, after sourcing `.breezy-dev/env.sh`:

```bash
bun run breezy:preview
```

It builds `packages/shell-ui`, deploys the preview Worker with
`wrangler.preview.jsonc`, uploads `SESSION_SECRET` (and VAPID keys if present), and
checks `/api/health`. Preview vars set `ENVIRONMENT=preview`,
`AUTH_ORIGIN`/`SHELL_APP_ORIGIN` to the workers.dev URL, and use the preview D1 with a
fresh schema. Model keys are not uploaded by default; set `BREEZY_PREVIEW_AI=1` when
running `bun run breezy:preview` only after the preview has access control, since
workers.dev URLs are public and dev-login is open there.

Caveats:

- Preview Workers are isolated from production D1/R2/DO, but their `*.workers.dev`
  URL is public and `ENVIRONMENT=preview` enables dev login (so browser tests and
  reviewers can sign in without Google OAuth). Do not put production-only secrets
  there. Artifact preview links still point at `PREVIEW_ORIGIN` (production artifact
  origin); local `/p/` works in preview because non-production local preview handling
  is enabled.
- One D1 database per live task: clean up on winddown and watch Cloudflare's D1
  account limits when many tasks run in parallel.
- The R2 bucket is shared by previews; test uploads remain there after winddown.

## Wind down

From the worktree (uses `.breezy-dev/task.json`):

```bash
bun run breezy:winddown
```

Or from the main checkout with an explicit slug:

```bash
bun run breezy:winddown --slug <slug>
```

It deletes the preview Worker and D1 database through the Cloudflare API, deletes the
remote branch when `--delete-remote-branch` is given, removes the git worktree and
local branch. Flags: `--dry-run`, `--keep-worktree`, `--no-cloud`.

`--ci` skips local git operations and only cleans Cloudflare resources (deriving
`breezy-<slug>` from `--slug`) and, with `--delete-remote-branch`, the GitHub branch.
CI cleanup runs from `.github/workflows/breezy-dev-cleanup.yml` when a `breezy/*` PR
closes or on manual dispatch. It needs repository secrets `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID`. CI cannot remove the worktree inside the sandbox; the agent
runs `bun run breezy:winddown` locally after merge, or the sandbox is cleaned up on a
schedule.

## Production deploy, docs and changelog

CI runs parallel `static` (lint/format/typecheck), `unit` (non-coverage Vitest
packages + TLA), `coverage` (board/shell-api/shell-ui `test:ci`), `build-app`
(all builds except docs, with `SHELL_BUILD_ID` set to the commit SHA) and
`build-docs` jobs. Tests run once per package; there is no duplicate `bun run test` +
`test:coverage`. Jobs run on Blacksmith 2 vCPU with Bun 1.5 (no pnpm cache). Turbo
local cache is restored from GitHub Actions cache and saved from `main`; docs builds
are not Turbo-cached because changelog depends on GitHub Releases, and
`SHELL_BUILD_ID` is hashed for production builds.

On `main` pushes, the `build-app` job uploads `shell-ui-dist`; the `build-docs` job
publishes the GitHub release before building so the Vocs changelog includes the
current deployment, builds `packages/docs` (Vocs full-static at `/docs`), and
uploads `docs-dist` + `release-meta` artifacts. Failed CI removes the unpublished
release.

`.github/workflows/deploy.yml` runs after `CI` succeeds on `main` (or on manual
workflow dispatch). It needs repository secrets `CLOUDFLARE_API_TOKEN` (Workers
Scripts/D1 edit) and `CLOUDFLARE_ACCOUNT_ID`. On `workflow_run` it:

1. checks out the exact deployed commit;
2. downloads the CI `shell-ui-dist`, `docs-dist` and `release-meta` artifacts and
   embeds docs at `packages/shell-ui/dist/docs` via `bun run docs:embed`;
3. applies pending remote D1 migrations and runs `wrangler deploy`;
4. smoke-tests `/api/health`, `/version.json` (must match the commit SHA), `/docs/`,
   and `/docs/changelog/`; a failed deployment removes the release using the uploaded
   metadata.

Manual workflow dispatch has no CI artifact, so it publishes the release, builds UI
and docs concurrently, embeds docs, and then runs the same migrate/deploy/smoke
steps.

Docs live at `https://breezy.zsx.app/docs` and the changelog at
`https://breezy.zsx.app/docs/changelog`. The changelog is rendered by Vocs from GitHub
Releases (`vocs.config.ts` uses `Changelog.github({ repo: "brzy-dev/v5" })`) and the
deploy workflow publishes one release per deployment with generated release notes; no
separate changelog file needs editing. Update
`packages/docs/src/pages` (and `docs/shell/*.md` when product design changes) in the
same PR as the behavior change.

Local production-equivalent deploy from the repo root:
`bun run --filter @uikit/shell-api deploy` (builds UI + docs, embeds `/docs`, runs
`wrangler deploy`; run remote migrations separately if needed).

## PR evidence and artifacts

Pull request artifacts are the canonical place for verification evidence. They are a
GitHub public-preview feature: each maintainer must enable **Feature preview → Pull
Request Artifacts**, and the sandbox installs the `github/gh-pr-artifact` CLI extension
in `init-sandbox.sh`.

Evidence policy:

- **User-visible changes** (UI, UX, interaction, copy, mobile, visual regressions):
  publish a Markdown PR artifact named `verification-report` or `ui-walkthrough` with
  before/after screenshots for static changes and a short screen recording for flows,
  animations, responsive/mobile behavior, or bug repros. Include what was tested, the
  preview URL, and the commit SHA. Do not attach secrets, tokens, or personal data.
- **Backend/API/CLI/docs-only changes:** publish a verification artifact with test
  commands/results, API/smoke output, and preview/links; screenshots or recordings are
  optional unless behavior is visible.
- Store capture files under `.breezy-dev/evidence/` (gitignored) rather than committing
  binaries to the repo.
- Every artifact is associated with the PR head commit by default. Re-publish or pass
  `--commit <sha>` if evidence describes an older commit. Publishing the same artifact
  name updates it in place.
- The maintainer must inspect the Artifacts tab and block UI changes whose evidence is
  missing, stale (wrong commit), or does not cover the acceptance criteria.

```bash
# Capture via Playwright/browser into .breezy-dev/evidence/, write report.md, then:
gh pr-artifact publish <PR-URL> \
  --name verification-report \
  --body-file .breezy-dev/evidence/report.md \
  --attach .breezy-dev/evidence/before.png \
  --attach .breezy-dev/evidence/after.png
```

## Preview fixtures and seeds

Preview links in PRs must be ready to exercise the change immediately. Reviewers
should not have to create records or move data around by hand to see the behavior.

- **Seed the dev-login workspace.** Previews use open dev login; the UI signs in as
  `dev@breezy.local` and lands in that user's workspace. Seed minimal synthetic
  fixtures there (projects, threads, resources, etc.) so the changed flow is visible
  on first load. Use neutral, synthetic names and content — no production secrets,
  private user data, or real customer records.
- **Match the change.** Fixtures should exercise the acceptance criteria and the
  interesting edge cases (enough items to reorder, an expanded project, an empty
  state if the change affects one). Prefer a small fixture set over a full demo
  workspace.
- **Document the seeded state** in the PR body: what exists, the expected starting
  order/state, and what the reviewer should try. Mention the dev-login workspace so
  reviewers do not sign in with a different email and see an empty workspace.
- **Restore it after verification.** Browser/API checks often change the fixtures
  (reordering, archiving, renaming). Put the preview back into the documented
  starting state when you finish, or reseed it, so the reviewer sees the state the
  PR describes.
- **Preview-only.** Fixtures, seed scripts, and seed API calls must only target the
  isolated preview Worker/D1 (or local dev), never production. Prefer an idempotent
  seed script or a short list of API calls using dev login:

  ```bash
  BASE=https://breezy-<slug>.runcible.workers.dev
  curl -s -c /tmp/preview.jar -H 'content-type: application/json' \
    -X POST "$BASE/api/auth/dev-login" -d '{}'
  # Read the workspace id from /api/shell/me, then create synthetic fixtures
  # through the normal API and set the documented starting order/state.
  ```

- Backend/API/CLI-only PRs still benefit from a seeded preview when the reviewer can
  inspect the result; at minimum document any fixture used for smoke tests.

## PR readiness

Before requesting review, the PR should satisfy all of these:

1. The branch is rebased on the latest `main` and mergeable (`gh pr view --json
   mergeStateStatus` is not `DIRTY`/`BEHIND`). Main moves during a task and a
   conflicted PR may not run CI — rebase, force-push with lease, and re-run
   verification.
2. `bun run verify` and targeted tests pass, and CI builds are green on the current
   head.
3. The preview is deployed from the current head and, for user-visible changes,
   seeded per [Preview fixtures and seeds](#preview-fixtures-and-seeds).
4. The PR artifact is published for the current head commit (re-publish after every
   push, rebase, or preview redeploy) and includes before/after evidence from the
   seeded preview.
5. The PR body follows `.github/PULL_REQUEST_TEMPLATE.md` and links the preview,
   seeded state, artifact, docs updates, risk/rollback, and Linear issue.
6. A human maintainer (Vladimir or Jonah) is requested as reviewer in the PR and
   thread; never self-approve or merge before explicit approval.

### Waiting on PR events (GitHub Event Streams)

The sandbox [`init-sandbox.sh`](../../scripts/breezy-dev/init-sandbox.sh) installs
`gh >= 2.105.0` so agents can wait with `gh event listen` instead of polling/sleep
loops. Event Streams is a preview feature on `github.com`; if an account cannot use
it, fall back to bounded `gh pr checks`/`gh pr view` reads rather than a busy loop.

- **CI completion:** run `gh pr checks <PR-URL>` once, then if pending wait with
  `gh event listen --resource <PR-URL> --event com.github.pull_request.check_suite.status.changed.v1 --timeout 15m`.
  Each check suite emits its own event; read current checks after each event (and
  after the listener attaches) and repeat only while other suites are pending.
- **Review submitted:** `gh event listen --resource <PR-URL> --event com.github.pull_request.review.submitted.v1 --timeout 30m`,
  then read `gh pr view <PR-URL> --json reviews`.
- **Merge/close/head/conflict:** listen for
  `com.github.pull_request.state.changed.v1`,
  `com.github.pull_request.head.changed.v1`, or
  `com.github.pull_request.merge_conflict.v1`.
- Combine `--event` flags/commas, use `--count` or `--follow` for continuous
  listening, `--jq` to print only needed fields (for example `.data.conclusion` for
  check suites), and `--timeout` to bound waits (exit status 8 on timeout).
- Events are not replayed; read current PR state immediately after the listener
  attaches and after each event. Subscriptions expire after 24h; events are only
  available on `github.com`.

## Agent workflow

One task per worktree/thread; parallel tasks use separate worktrees and previews.

1. In the thread, agree the task and Linear issue. From `/workspace/repo`, run
   `git pull --ff-only` to pick up the latest `main` scripts, then
   `bun run breezy:scaffold <slug> --issue <id>`.
2. Implement in the worktree, add/adjust tests, run `bun run verify` and targeted tests;
   for user-visible features deploy a preview, seed the dev-login workspace with
   minimal fixtures for the changed flow, and verify in a browser. Capture
   screenshots/video into `.breezy-dev/evidence/`.
3. Rebase on the latest `main` if needed, push `breezy/<slug>`, open a PR against
   `main` using `.github/PULL_REQUEST_TEMPLATE.md`, publish the PR artifact described
   above, restore the preview seed state, and update Linear with branch/PR/preview/
   artifact links.
4. Request review from a human maintainer (Vladimir or Jonah) in the thread and on the
   PR; do not self-approve. There is no automated reviewer or GitHub PR webhook. The
   maintainer reviews the diff, tests, security/authz, performance, complexity, docs,
   preview fixtures, and the PR Artifacts tab (including visual evidence for UI
   changes). Wait for CI and review events with `gh event listen` (`--event`), not
   polling loops; read current PR state after each event. Fix blocking findings and
   push; rebase if main advanced, redeploy the preview, restore the seed state,
   re-publish evidence for the new head, and ask for re-approval.
5. After required CI and explicit maintainer approval, merge (repo policy is
   rebase-only; no merge or squash commits). The Deploy workflow runs after CI
   succeeds on `main`, deploys to
   `breezy.zsx.app`, embeds `/docs`, and refreshes `/docs/changelog`; verify production
   smoke (and the deployed `/version.json` SHA).
6. Update Linear with final docs/manual links (`https://breezy.zsx.app/docs` and
   `/docs/changelog`), then `bun run breezy:winddown`. Never commit `.breezy-dev/`,
   `.dev.vars`, `.env.local`, preview config or tokens.
