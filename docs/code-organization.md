# Code organization

The UI is organized by feature, not by file type. `BoardApp.tsx` is composition
only; `BoardSurface` owns board interaction and orchestration.

## Rules

- One exported React component per `.tsx` file.
- Private subcomponents may remain in the parent file when they are only used
  there and the file stays under roughly 250 lines.
- Icons are the exception: use the single `Icon`/`TOOL_ICON` module rather than
  one file per glyph.
- Pure browser helpers live in `.ts`; components and React hooks live in
  `.tsx`.
- Do not add barrels. Import from the concrete module to avoid cycles.
- New files must pass complexity 8 and 50 lines per function without lint
  overrides. Legacy files being decomposed carry temporary file-level disables;
  remove them as sections move out.

## Board layout

```text
packages/board/src/board/
  BoardApp.tsx          primitive creation and app composition
  board.ts              public primitive and reactive behavior
  model.ts              domain types, colors, seed, persistence
  app-types.ts          board/cloud/presence types
  surface/              BoardSurface, presence, sync, export, render
  selection/            selection toolbar and its menus
  canvas/               object rendering, editing, image preparation
  chrome/               toolbar, zoom, status, search, autosave
  connectors/           connector and context menus
  menus/                command palette, definitions, icons
  icons/                shared icons and the tool icon map
  agent/                agent panel, messages, composer, trace, prompts
  comments/             comments API, formatting, pins, popovers
  versions.tsx          version history panel
```

## Completed extraction

- `icons/icons.tsx` — all shared icons and `TOOL_ICON`
- `canvas/` — object rendering/editing, code gutters, image preparation
- `chrome/` — toolbar, zoom bar, autosave, document status, image search
- `surface/` — BoardSurface and collaboration hooks
- `selection/` — selection toolbar
- `connectors/` — connector/context menus
- `menus/` — command definitions, dialog, palette composition, icons
- `agent/` — panel messages, composer, trace, attachments, API, prompts
- `comments/` — API, formatting, state, avatar, and comments pane
- `packages/app/src/docs/` — toolbar, cards, library, notifications, account
- `packages/app/src/login/` — passkeys, account, API, types
- `packages/api/src/routes/` — agent, board, docs, versions, comments,
  notifications, images, assets
- `packages/api/src/` — authz, versions, comments, images, agent prompts

## Current composition

```text
BoardApp.tsx                54
surface/board-surface.tsx   18
selection/selection-view    45
app.ts                      69
agent.ts                   ~1382
```

`BoardSurface` is composition over 11 hooks and 9 render/chrome components.
`SelectionView` is composition over 23 focused selection modules. The API is
middleware plus routers; the agent runtime is the BoardAgent class plus
context, storage, tool schemas, and standalone tool helpers.

Remaining work is test coverage for the extracted selection helpers and keeping
the module boundaries as new behavior lands. The full suite, lint, typecheck,
and coverage floor must stay green.
