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
  canvas files listed in `.oxlintrc.json` carry temporary rule overrides while
  they are split up; do not add to that list.
