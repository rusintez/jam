# Code organization

The UI is organized by feature, not by file type. The goal is to keep
`BoardApp.tsx` as composition only and make each extracted module independently
reviewable.

## Rules

- One exported React component per `.tsx` file.
- Private subcomponents may remain in the parent file when they are only used
  there and the file stays under roughly 250 lines.
- Icons are the exception: use the single `Icon`/`TOOL_ICON` module rather than
  one file per glyph.
- Pure browser helpers live in `.ts`; components live in `.tsx`.
- Do not add barrels. Import from the concrete module to avoid cycles.
- New files must pass complexity 8 and 50 lines per function without lint
  overrides.

## Board layout

```text
packages/board/src/board/
  BoardApp.tsx          composition, cloud sync, app-level state
  board.ts              public primitive and reactive behavior
  model.ts              domain types, colors, seed, persistence
  canvas/               object rendering, editing, image preparation
  chrome/               toolbar, zoom bar, autosave
  icons/                icon components and the tool icon map
  agent-panel.tsx       agent panel (pending split into agent/)
  comments.tsx          comments UI (pending split into comments/)
  versions.tsx          version history panel
```

## Completed extraction

- `icons/icons.tsx` — all shared icons and `TOOL_ICON`
- `canvas/object-content.tsx` — text, image, section, and diamond rendering
- `canvas/object-editor.tsx` — content-editable text/code editor
- `canvas/object-view.tsx` — object view composition
- `canvas/code-dom.ts` — code gutters and duplicate-block normalization
- `canvas/image.ts` — paste/upload image preparation
- `chrome/toolbar.tsx` — toolbar, shape menu, insert/comment tools
- `chrome/zoom-bar.tsx` — zoom, view, export, theme, and fullscreen controls
- `chrome/autosave.tsx` — debounced local autosave
- `agent/` — trace, composer, attachments, API, and types
- `comments/` — API, formatting, state, avatar, and comments pane
- `packages/app/src/docs/` — toolbar, cards, library, notifications, account
- `packages/app/src/login/` — passkeys, account, API, and types
- `packages/api/src/images.ts` — Openverse/Wikimedia image search
- `packages/api/src/comments.ts` — comment persistence and notifications

`BoardApp.tsx` is now about 5.5k lines, down from 6.7k. `agent-panel.tsx` is
1.16k lines, `comments.tsx` is 601 lines, `packages/api/src/app.ts` is
1.3k lines, and `packages/app/src/docs.tsx` is 810 lines. The remaining large units are `BoardSurface`, `SelectionView`,
`CommandPalette`, `ShareDialog`, `ImageSearchDialog`, and `agent.ts`.

## Remaining phases

1. Finish `agent-panel.tsx` message-list and header extraction.
2. Extract the comment pins and thread popover.
3. Extract `CommandPalette` command definitions from its UI.
4. Split the remaining `app.ts` Hono route registrations into `routes/` and
   `agent.ts` tools into `agent/tools/`.
5. Split `BoardSurface` and the command palette inside `BoardApp.tsx`.

Each phase should be behavior-neutral, keep the full test suite green, and avoid
lowering the coverage floor.
