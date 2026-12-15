# Agent notes

Before changing anything that uses ui-sdk:

1. If the `ui-sdk` skill is installed, follow it.
2. Read `node_modules/@ui-sdk/react/docs/llms.txt`.
3. To build a new component or behavior, search
   `node_modules/@ui-sdk/react/docs/core.md` by heading, then read
   `node_modules/@ui-sdk/react/docs/rendering.md`.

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
  keep the board coverage floor green (`pnpm coverage:gaps` lists gaps).

## Code navigation with CodeGraph

This repo has a local CodeGraph index (`.codegraph/`, gitignored database; its
`.gitignore` is committed) and the CLI is a root dev dependency. The tree is
split into many feature modules, so use CodeGraph before broad `grep`/`glob`
exploration for architecture, flows, callers, impact, and "where is X?":

- MCP clients: call `codegraph_explore` with a natural-language question or a bag
  of symbol/file names. It returns verbatim line-numbered source plus call paths
  and blast radius.
- CLI fallback: `pnpm exec codegraph explore "<question>"`,
  `pnpm exec codegraph node <symbol|file>`,
  `pnpm exec codegraph callers <symbol>`, or
  `pnpm exec codegraph impact <symbol>`.
- Use `pnpm codegraph:status` to check the index, `pnpm codegraph:sync` for a
  manual incremental sync, and `pnpm codegraph:reindex` after upgrades or when
  the index warns it predates the engine. `pnpm exec codegraph init` builds a
  fresh index on a new checkout.
- Start with CodeGraph and stop once it answers; read a file directly only for
  exact edit context or when CodeGraph marks it stale. Use `codegraph files
  --format package` to see the monorepo split. Do not commit machine-specific
  MCP config.

## Commands

- `pnpm dev` starts the Vite app through Turbo.
- `pnpm build` typechecks and builds the Vite app.
- `pnpm typecheck`, `pnpm test`, `pnpm test:coverage`
- `pnpm lint`, `pnpm format`, `pnpm format:check`

## Code conventions

- Prefer type aliases over interfaces, and prefix object/domain types with `I`
  (`type IUser = {}`) in new code.
- Prefer arrow functions; omit parentheses around a single parameter.
- Use `node:assert/strict` in tests instead of throwing manually.
- Name Zod schemas `zThing` (`zUser`), not `thingSchema`.
- Keep imports extensionless and use bundler module resolution.
- New code must stay under complexity 8 and 50 lines per function. The legacy
  files listed in `.oxlintrc.json` carry temporary rule overrides while they
  are split up; do not add to that list.
- Target source modules at ≤300 lines and split by feature/domain boundary, not
  by one function per file. Keep related operations and their small helpers
  together as deep modules. Do not create broad catch-all barrels; the existing
  feature entrypoint files are stable facades for their feature.
- Source files under 300 lines are the goal for new and split code; large test
  suites are split by feature when they are next touched.
