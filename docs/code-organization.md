# Code organization

The UI is organized by feature, not by file type. `BoardApp.tsx` is composition
only; `BoardSurface` owns board interaction and orchestration.

## Navigating the tree

This project is indexed with CodeGraph. Use `codegraph_explore` (MCP) or
`pnpm exec codegraph explore "<question>"` (CLI) to jump from a feature to the
right module, symbol, callers, and impact radius without scanning the whole
folder tree. See [AGENTS.md](../AGENTS.md) for the agent workflow. Use `ast-grep` (`pnpm exec
ast-grep` / `pnpm sg`) for AST-level search and mechanical rewrites, and
`pnpm snapshot` (`repomix --compress`) for compact architectural snapshots of
the module tree.

## Rules

- Group code by **domain/feature** and build deep modules: one module owns a
  coherent operation, hides its helpers, and exposes a small interface.
- Target **≤300 lines per source module**. Split at feature boundaries when a
  file grows; do not split into one-function files.
- Feature entrypoints such as `board.ts`, `model.ts`, `comments.tsx`,
  `agent-panel.tsx`, and `connectors/menus.tsx` are stable facades. Do not add
  broad catch-all barrels; inside a feature import concrete modules.
- Prefer one primary React component per `.tsx` file. Small cohesive
  subcomponents may stay together when only used there and the file stays under
  the 300-line target.
- Icons are the exception: use the single `Icon`/`TOOL_ICON` module rather than
  one file per glyph.
- Pure browser/state helpers live in `.ts` (coverage includes `src/**/*.ts`);
  components and React hooks live in `.tsx`. New `.ts` modules need tests to
  keep the coverage floor green.
- New code must stay under complexity 8 and 50 lines per function without lint
  overrides. Only the `board.ts` / `flow.ts` primitive composition callbacks
  and the existing board test suite carry overrides in `.oxlintrc.json`; never
  add new source overrides.
- Large test suites are split by feature when they are next touched.

## Board layout

```text
packages/board/src/board/
  BoardApp.tsx          primitive creation and app composition
  board.ts              primitive composition and remaining API wiring
  engine/               deep feature modules
    connectors/         geometry, display, box, labels, ops, target,
                        actions/connect/path/reconnect interactions
    agent/              action types, actions, add, transform
    move/               draft, snap, style, move wiring/options
    selection/          ops, actions, delete/arrange, style, selection
    editing-actions.ts  text/markdown editing session
    object-creation.ts  object/image/code-block creation
    snapshot-wiring.ts  history/restore/remote sync wiring
    shell-actions.ts    tools, shortcuts, mount, export
    create-interactions.ts / manipulation-actions.ts / shift-tracker.ts
    geometry.ts         sides, curves, snapping, gap math
    routes.ts           dogleg/normalized connector routes
    history.ts          snapshot stack and undo/redo counts
    clipboard.ts        copy/duplicate/paste planning
    keyboard.ts         keyboard command handler
    create-object.ts / create-gesture.ts
    frame-pointer.ts / section-gesture.ts
    resize.ts / resize-gesture.ts
    text-commit.ts / text-fit.ts
    image-ops.ts / markdown-ops.ts / object-style.ts
    gap-snap.ts / touch-state.ts / types.ts / dom.ts / controls.ts
  render/               slot definitions and slot-local helpers
    frame-slots.ts, object-slot.ts, object-attrs.ts,
    connector-slot.ts, selection-slots.ts, overlay-slots.ts, types.ts
  model/                domain model split by concern
    types.ts, colors.ts, objects.ts, seed.ts, saved.ts
  surface/              BoardSurface, presence, sync, export, render
    cloud/              sync feature
      types.ts          cloud state/context/runtime types
      reducer.ts        pure cloud state transitions and actions
      engine.ts         load/save/retry/conflict/pending-save effects
      use-cloud-sync.tsx hook entrypoint
    export/             PNG/PDF/capture export helpers and hooks
  selection/            selection toolbar and its menus
  canvas/               object rendering, editing, image preparation
  chrome/               toolbar, zoom, status, search, autosave
  connectors/           connector geometry/menus (entrypoint menus.tsx)
  menus/                command palette, definitions, icons
  icons/                shared icons and the tool icon map
  agent/                agent panel, messages, composer, trace, prompts
  comments/             comments hooks, pins, composer, popovers, API
  versions/             version history panel, hook, icons, types
  rich-text/            sanitizer and rich-text projection helpers
  share/                sharing type contracts
```

The flow primitive follows the same split:

```text
packages/board/src/flow/
  flow.ts               primitive composition and slots
  engine.ts             types, seeds, ports, routing, layout helpers
  operations.ts         pure flow operations and patches
  frame-slots.ts        frame/grid/world slot definitions
  slots.ts              node/port/handle/lasso/zoom/popup slots
  slot-types.ts         slot state/API contracts
  parts.ts              React part mappings
  app/                  view, scene, edges, chrome, toolbar, status
```

## Completed extraction

- `board/engine/` — geometry, connector routes/labels, path edits/gestures,
  connect/reconnect/create gestures, move snapping/styles, resize logic,
  history, clipboard, keyboard, agent actions, images, markdown, object styles,
  text commit, and touch state
- `board/render/` — frame, object, connector, selection, lasso, and zoom slots
- `board/model/` — types, colors, object normalization, seed, saved state
- `board/comments/` — hooks, composer, pins, popovers, shared helpers
- `board/agent/` — panel view, history/chat/event hooks, composer, messages,
  proposals, trace, API, prompts
- `board/connectors/` — popovers, connector menu, path editor, menus facade
- `flow/engine.ts` — flow types, seeds, ports, routing, layout helpers
- `icons/icons.tsx`, `canvas/`, `chrome/`, `surface/`, `selection/`, `menus/`
- `packages/app/src/docs/` — toolbar, cards, library, notifications, account
- `packages/app/src/login/` — passkeys, account, API, types
- `packages/api/src/routes/` — agent, board, docs, versions, comments,
  notifications, images, assets
- `packages/api/src/` — authz, versions, comments, images, agent prompts

## Current composition

```text
board.ts                 282
flow.ts                  293
agent.ts                 103
App.tsx                   21
BoardApp.tsx              61
```

All source modules are currently at or below the 300-line target; the largest
are `flow.ts` (293), `board/chrome/toolbar.tsx` (292), and
`api/auth/passkeys.ts` (288). Large board test files remain under the existing
test lint override and are split by feature when next touched. The full suite,
lint, typecheck, and coverage floor must stay green after each slice.
