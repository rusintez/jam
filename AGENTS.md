# Agent notes

Before changing anything that uses ui-sdk:

1. If the `ui-sdk` skill is installed, follow it.
2. Read `packages/board/node_modules/@ui-sdk/react/docs/llms.txt` (the docs are
   installed with the board workspace package).
3. To build a new component or behavior, search
   `packages/board/node_modules/@ui-sdk/react/docs/core.md` by heading, then
   read `packages/board/node_modules/@ui-sdk/react/docs/rendering.md`.

## Workspace

- `packages/board` is the React/TypeScript canvas UI. It exports source
  directly from `src/index.ts`; there is no library build and `noEmit` is on.
- `packages/app` is the Vite shell. `packages/board` is consumed as a
  workspace package.
- The board primitive is `packages/board/src/board/board.ts`; the flow
  primitive is `packages/board/src/flow/flow.ts`.
- Board internals are organized by feature: `board/engine/` for pure state,
  geometry, gestures, actions and history; `board/render/` for slot wiring;
  `board/model/` for domain types, colors, seed and persistence. `board.ts`,
  `model.ts`, `comments.tsx`, `agent-panel.tsx` and `connectors/menus.tsx` are
  stable entrypoints/facades. Keep feature internals deep and import concrete
  modules inside a feature.
- Pure logic belongs in `.ts` files so it is included in coverage; React
  components and hooks live in `.tsx`. Any new `.ts` module needs tests that
  keep the board coverage floor green (`bun run coverage:gaps` lists gaps).
- Before changing board mobile or touch behavior, read [docs/mobile.md](docs/mobile.md).
  Keep tap targets usable, prevent iOS input zoom with 16px inputs, and respect
  the visual viewport when the keyboard is open.

## Shell (isolated product, docs-first)

A new multiplayer ChatGPT/Codex-style web workspace is planned in two isolated
packages: `packages/shell-ui` and `packages/shell-api`. Do not import existing
Jam packages into them or reuse Jam bindings. Before any Shell work, read:

- [docs/shell/README.md](docs/shell/README.md) — locked decisions, glossary, compaction protocol
- [docs/shell/architecture.md](docs/shell/architecture.md) — product/tenancy/system architecture
- [docs/shell/frontend.md](docs/shell/frontend.md) — `shell-ui` architecture and ui-sdk/component plan
- [docs/shell/backend.md](docs/shell/backend.md) — `shell-api` Cloudflare/D1/DO/pi-durable/Fly Sprites design
- [docs/shell/plan.md](docs/shell/plan.md) — milestones, acceptance criteria, guardrails and next step
- [docs/shell/breezy-dev.md](docs/shell/breezy-dev.md) — maintainer SDLC: `breezy-dev` sandbox, worktrees, previews, PR evidence artifacts, deploy/docs/changelog

Update `docs/shell/plan.md` status and decision log as work progresses so
future sessions can resume without chat history.

### Maintainer workflow rules (binding)

These rules apply to Breezy work done in the `breezy-dev` sandbox/threads and to any
PR against this repository. The operational skill is `breezy-dev-maintainer`; this
file and [docs/shell/breezy-dev.md](docs/shell/breezy-dev.md) remain the repo source
of truth.

- One task = one `breezy/<slug>` branch + worktree; do not push directly to `main`.
  Merge only rebase-only after required CI and explicit approval from a human
  maintainer (Vladimir or Jonah). There is no automated reviewer or PR webhook:
  the agent opens the PR and asks the maintainer to review/approve; never
  self-approve.
- Run `bun run verify` (plus targeted tests and browser verification for user-visible
  behavior). Update tests, `packages/docs/src/pages`, and `docs/shell/*.md` (including
  `docs/shell/plan.md` status/decisions) in the same PR.
- Publish a GitHub Pull Request Artifact (`gh-pr-artifact publish <PR-URL> ...`) for
  every PR. User-visible UI/UX changes require before/after screenshots or a short
  screen recording plus verification notes and preview URL. Backend/API/CLI/docs-only
  changes require a verification report with test/smoke results. Evidence must match
  the PR head commit; the maintainer must inspect the Artifacts tab and block UI PRs
  with missing, stale, or incomplete artifacts before approving.
- Seed user-visible PR previews so the reviewer can exercise the changed flow
  immediately after dev login: seed the preview's default dev-login workspace
  (`dev@breezy.local`) with minimal synthetic fixtures (no production secrets or
  personal data), state the seeded starting state in the PR body, and restore it
  after verification. See [Preview fixtures and seeds](docs/shell/breezy-dev.md#preview-fixtures-and-seeds).
- Before requesting review, rebase onto the latest `main` if it advanced (a
  conflicted PR may not run CI), redeploy the preview from the new head, re-run
  browser verification, and re-publish the PR artifact for the new commit. The PR
  must be mergeable and its preview and evidence must match the head commit.
- Keep captures in `.breezy-dev/evidence/` and never commit `.breezy-dev/`, `.dev.vars`,
  `.env.local`, tokens, or evidence binaries. Never expose sandbox credentials or link
  the `breezy-dev` sandbox to normal member threads.
- Production deploys only through `.github/workflows/deploy.yml` after CI on `main`;
  do not deploy production from the sandbox. Changelog is generated from GitHub
  Releases; docs/changelog deploy automatically with the app.
- Wait for PR checks/reviews with `gh event listen` (`check_suite.status.changed.v1`,
  `review.submitted.v1`, `state.changed.v1`) instead of polling or sleep loops; read
  current PR state after attach/event, bound waits with `--timeout`, and use bounded
  `gh pr checks`/`gh pr view` only as fallback when Event Streams is unavailable.

## Code navigation with CodeGraph

This repo has a local CodeGraph index (`.codegraph/`, gitignored database; its
`.gitignore` is committed) and the CLI is a root dev dependency. The tree is
split into many feature modules, so use CodeGraph before broad `grep`/`glob`
exploration for architecture, flows, callers, impact, and "where is X?":

- MCP clients: call `codegraph_explore` with a natural-language question or a bag
  of symbol/file names. It returns verbatim line-numbered source plus call paths
  and blast radius.
- CLI fallback: `bunx codegraph explore "<question>"`,
  `bunx codegraph node <symbol|file>`,
  `bunx codegraph callers <symbol>`, or
  `bunx codegraph impact <symbol>`.
- Use `bun run codegraph:status` to check the index, `bun run codegraph:sync` for a
  manual incremental sync, and `bun run codegraph:reindex` after upgrades or when
  the index warns it predates the engine. `bunx codegraph init` builds a
  fresh index on a new checkout.
- Start with CodeGraph and stop once it answers; read a file directly only for
  exact edit context or when CodeGraph marks it stale. Use `codegraph files
  --format package` to see the monorepo split. Do not commit machine-specific
  MCP config.

## Structural search and rewrite with ast-grep

Use ast-grep (`bunx ast-grep`, or `bun run sg` as the shortcut script) when
you need syntax-aware searches or mechanical rewrites across the feature tree.
It understands AST patterns rather than text, so metavariables like `$X` and
`$$$ARGS` match expressions safely:

```bash
# Search (read-only)
bunx ast-grep run -p 'old($A)' -l ts packages
bunx ast-grep run -p 'if ($A) { $$$BODY }' -l tsx packages/board/src

# Rewrite (preview first; -U applies all matches, -i opens an interactive review)
bunx ast-grep run -p 'old($A)' -r 'new($A)' -l ts packages
bunx ast-grep run -p 'old($A)' -r 'new($A)' -l ts --interactive packages

# Structure outline for a file or directory
bunx ast-grep outline packages/board/src/board/board.ts
```

Prefer ast-grep over regex/sed for code transformations, review `git diff`,
and run `bun run verify`. Do not use it to hand-wave semantic/type refactors that
need compiler feedback.

## High-level snapshots with Repomix

For a compact architectural snapshot, generate a compressed Repomix pack
(declarations and structure, not full bodies):

```bash
bun run snapshot                 # high-level: manifests, entrypoints/facades,
                              # full directory tree, code-organization (gitignored)
```

`bun run snapshot` is the default for architecture/orientation (about 10k tokens,
with a 15k token budget guard). Do not pack the entire source tree or whole repo
by default: full compressed packs are ~80k–130k tokens, stale quickly, and
duplicate what CodeGraph should fetch on demand. For a narrower question, pass
explicit Repomix `--include` patterns instead. Use snapshots to orient on
package/module boundaries; they are derived summaries, not source of truth.
Read concrete modules and verify with tests before editing.
`repomix-output.*` is ignored in git.

## Commands

- `bun run dev` starts the Vite app through Turbo.
- `bun run build` typechecks and builds the Vite app.
- `bun run typecheck`, `bun run test`, `bun run test:coverage`
- `bun run lint`, `bun run format`, `bun run format:check`
- `bun run --filter @uikit/evals test` runs deterministic agent eval checks;
  `bun run --filter @uikit/evals eval` runs live tool/skill/workflow evals. When
  changing agent prompts, tool schemas, or `BOARD_SKILLS`, update scenarios
  under `packages/evals/scenarios/` and see `docs/agent-evals.md`.

## Code conventions

- Prefer type aliases over interfaces, and prefix object/domain types with `I`
  (`type IUser = {}`) in new code.
- Prefer arrow functions; omit parentheses around a single parameter.
- Use `node:assert/strict` in tests instead of throwing manually.
- Name Zod schemas `zThing` (`zUser`), not `thingSchema`.
- Keep imports extensionless and use bundler module resolution.
- New code must stay under complexity 8 and 50 lines per function. Only the
  `board.ts` / `flow.ts` primitive composition callbacks and the existing board
  test suite carry overrides in `.oxlintrc.json`; do not add new source
  overrides.
- Target source modules at ≤300 lines and split by feature/domain boundary, not
  by one function per file. Keep related operations and their small helpers
  together as deep modules. Do not create broad catch-all barrels; the existing
  feature entrypoint files are stable facades for their feature.
- Source files under 300 lines are the goal for new and split code; large test
  suites are split by feature when they are next touched.
