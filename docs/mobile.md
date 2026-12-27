# Mobile usability

The board is desktop-first, but phone and touch layouts must remain usable.
Treat `max-width: 720px` and `pointer: coarse` as mobile contexts.

## Core rules

- **Tap targets:** interactive controls should be at least 36px and ideally
  44px on touch. Dense board chrome uses 36px minimum; primary actions such as
  comment submit are 40px+. Never rely on hover or tiny 20px icon buttons.
- **Tap, don't hover:** use pointer/click handlers that work without hover.
  Interactive board chrome — selection-toolbar controls, menus, and dialogs —
  must use pointer events (`onPointerDown` with `preventDefault`) rather than
  `onMouseDown`; touch taps do not reliably synthesize mouse events inside the
  canvas. Keep
  `pointer-events: auto` on overlay controls and avoid blocking taps with
  invisible layers.
- **Editing text on touch:** double-tap enters editing (including sections),
  while a single tap/drag moves the object. The selection toolbar also exposes
  an explicit **Edit text** action for editable objects. Keep contenteditable
  editors at ≥16px with both `user-select: text` and `-webkit-user-select: text`
  so mobile browsers allow typing.
- **Focus and panning:** pointer/touch focus never reveals or pans the viewport,
  and focus reveal is skipped while editing; only keyboard focus reveals
  objects that fit the visible canvas. Editors focus synchronously in a layout
  effect with `preventScroll` so the mobile keyboard opens without a pan jump.
- **Selection popovers:** font, color, alignment, and arrange menus measure
  against the visual viewport and flip above the trigger when they would fall
  below the keyboard, then shift horizontally into view; tall menus cap their
  height and scroll instead of extending off-screen. Selection popovers reset
  whenever the selection changes and dismiss on outside pointerdown, Escape, or
  window blur; the zoom/More view menu dismisses the same way.
- **Inputs must not zoom iOS:** set input, textarea, select, and contenteditable
  title/editor font sizes to at least 16px on mobile contexts. Keep the submit
  action visible next to the input.
- **Respect the virtual keyboard:** use the `VisualViewport` API when a focused
  input matters. `useVisualViewport()` in
  `packages/board/src/board/surface/use-visual-viewport.tsx` sets
  `--board-vv-height` and `--board-vv-bottom` on the document root; CSS can use
  them with `dvh` fallbacks. Do not position important controls using only
  `window.innerHeight` or `100vh` while a keyboard may open.
- **iOS standalone full height:** installed iOS Home Screen apps with
  `viewport-fit=cover` report a `visualViewport.height`/`innerHeight` one
  status-bar shorter than the screen, leaving an un-layoutable strip at the
  bottom. In standalone/fullscreen display mode with the keyboard closed,
  `shell-ui` sizes `--shell-vh` and `html/body/#root` with `100vh` instead
  (CSS media fallback + `shellViewportStyle`); it switches back to pixel-based
  visual-viewport sizing while the keyboard is open. On coarse-pointer devices
  a focused input/textarea forces keyboard-open sizing even when WebKit shrinks
  `innerHeight` to match `visualViewport.height`, so the composer stays above
  the keyboard. Mobile sidebar sheet and overlay also size from
  `--shell-vh`/`--shell-vv-top` instead of `inset-y-0`. Both Shell HTML
  entrypoints must use `apple-mobile-web-app-status-bar-style="black-translucent"`
  together with `viewport-fit=cover`: with the opaque `black` style iOS keeps
  the layout viewport below the status bar while `100vh` still spans the full
  screen, pushing the bottom composer below the fold. `black-translucent` lets
  the root span the whole screen while topbar/sidebar apply
  `env(safe-area-inset-top)`.
- **iOS thread viewport:** `.shell-main` is a constrained flex column and
  `.shell-thread-view` uses `flex: 1; height: auto; min-height: 0` instead of
  percentage height chains; `.shell-composer-wrap` is `flex: none` and
  `.shell-timeline` owns the remaining scroll area. This keeps the composer
  inside the visible viewport (and above the bottom safe area) on iOS
  standalone regardless of content length, warnings, or follow-up chips.
- **Comment sheets:** below 720px or on coarse pointers, comment popovers are a
  bottom sheet centered over the board. They clear the bottom bar when the
  keyboard is closed and sit above the visual viewport bottom when it is open.
  Sheet height is capped by both `dvh` and the visual viewport height.
- **Safe areas:** include `env(safe-area-inset-top/bottom)` in fixed top and
  bottom chrome placements.
- **Single-row overflow, no wrapping:** fixed bars must fit the viewport. On
  screens ≤640px the bottom bar stays one row and measures available width.
  Tools are prioritized in this order: Select, Sticky note, Shape, Comment,
  Text, Hand, Section, Search images, Insert icon. Anything that does not fit
  is moved into the existing `…` menu, along with secondary view actions (dark
  mode, fullscreen, version history). This keeps Select/Sticky/Shape/Comment
  visible on narrow phones while Section, image search, and icon search
  overflow first. See `chrome/bottom-layout.ts` and
  `chrome/toolbar-overflow.tsx`. Top-bar actions should fit down to 320px
  without clipping; the mobile title flexes to fill the pill so the account
  avatar stays flush right.
- **Canvas gestures:** keep `touch-action: none` on the board frame so panning
  and object gestures work. Preserve the edge-swipe guard in
  `use-board-interactions.tsx`; do not put interactive chrome over the canvas
  edges unless it is intentionally modal.
- **Resize handles:** corners and four edge hit zones resize selections. Edge
  handles change only their axis and keep the opposite edge fixed (left/top
  edges update the offset); midpoint connector anchors sit above the edge hit
  zones so connecting still wins at the midpoint. Edge hit zones sit mostly
  outside the selection and stay transparent on hover/touch, and touch corners
  are 14px visual with larger invisible hit targets, so small images and icons
  stay visible.
- **Comments on touch:** comment pins are enlarged on coarse pointers, the
  comment placer says “Tap to place a comment”, and comment/reply composers use
  the same viewport-aware sheet.
- **Connector labels and path handles:** desktop double-click behavior is
  matched on touch with a 500ms double-tap helper (`engine/double-tap.ts`):
  connector labels open editing, and elbow path segments/joints remove/merge.
  Connector strokes, arrow caps, and hit targets use
  `calc(... * max(1, var(--board-inv, 1)))` so at small fit-to-screen zooms
  they keep a minimum screen size and arrowheads stay visible.

## Testing mobile changes

Run the full local stack from the README (`bun run dev:api` and `bun run dev`) with
development auth, open `/board/new`, and use a narrow preview viewport:

```text
390 × 844   iPhone-sized layout
390 × 480   keyboard-open visual viewport approximation
320 × 640   narrow-phone overflow check
```

Checklist:

1. Top bar and the single-row bottom bar stay inside the viewport; no clipped
   left/right controls. At 320px, Section/image/icon actions live in the `…`
   menu and Comment remains tappable in the bar.
2. Tap **Comment**, tap the canvas, type in the new comment composer, and
   submit. The textarea and submit button must stay above the keyboard when the
   viewport shrinks to 390 × 480.
3. The created pin is tappable, opens the thread, and the reply textarea plus
   reply button stay visible with the reduced viewport.
4. Close the thread via the × button; tap a comment pin to reopen it.
5. Select a sticky, tap **Edit text**, type into the focused editor, and blur
   to commit. Select a shape/text object and open the **Font size** menu; choose
   a size and confirm it applies.
6. Canvas pan, object tap/double-tap edit, and toolbar tool switching still work
   with the mobile chrome.
7. Run `bun run verify` and `bun run test:coverage`.
