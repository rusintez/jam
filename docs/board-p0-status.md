# Board P0 — status

> Historical P0 slice snapshot. Current features and limitations are documented in the [README](../README.md).

The new board runs at **`/board`**. The flow canvas stays at `/`.

This is the first P0 slice, not the whole spec. It is intentionally small enough
to use, so the interaction model can be judged before P1 adds sections, groups,
and the remaining connector features.

## Working

- Cmd/Ctrl+. toggles a canvas-only view, hiding the top bar, tools, zoom,
  status, and selection/connector overlays. Selection is preserved for return.
- Infinite light canvas: wheel/trackpad pan, Cmd/Ctrl+scroll or pinch zoom,
  hand tool, Space-drag, middle-drag, fit, zoom controls.
- Sticky notes, rectangles, ellipses, diamonds, and text objects.
- Sticky and text place on click. Rectangles, ellipses, and diamonds place on
  click at default size, or drag out from any corner with a live preview.
- Shape text stays centered while editing, not only when idle. Sticky and text
  objects keep their top-aligned text.
- Double-click or Enter/F2 to edit in place. Escape commits and exits. Sticky
  height grows with its text; empty text objects are removed.
- Bold, italic, and underline from the editing toolbar or Cmd/Ctrl+B/I/U.
  Formatting is stored as sanitized HTML, survives blur, reload, duplicate,
  copy/paste, and undo.
- Labels on rectangles, ellipses, diamonds, and plain text blocks have five
  font sizes: XL (32px), L (24px), M (18px), S (14px), and XS (12px). The size
  control sits in the selection toolbar, works while editing, and applies to
  mixed selections. Sticky notes keep their fixed note text size.
- The selection toolbar keeps alignment and fill color compact: each is a
  single dropdown trigger instead of buttons and always-visible swatches.
  Stickers use the ten-fill sticker palette. Rectangles, ellipses, and diamonds
  use a two-row figure palette with eleven solid and eleven tint fills; each
  swatch carries its own border color and white or tinted-dark label color.
  Swatch menus hide color names and keep them in accessible labels/tooltips. Plain text objects
  use the menu as text color, with readable ink variants and light/dark aware
  contrast. Existing boards migrate their old six-color values by object kind.
- Moving objects snaps to the grid as before, and also to other objects' edges
  and center lines with live alignment guides. The guide clears when the drag
  ends.
- Touch and phone support: tapping empty canvas clears the selection and closes
  the object toolbar on pointer-down, blurs any active editor, and focuses the
  canvas. Objects support double-tap-to-edit on touch. Resize handles, connector
  anchors, toolbar buttons, and menus are larger under a coarse pointer. The
  contextual toolbar clamps and wraps inside the viewport, the color menu
  right-aligns on touch, and the fixed chrome respects safe-area insets.
  Dragging empty canvas with one finger pans; dragging with two fingers pans
  and pinch-zooms around the gesture center. Object drags still move the object.
- Image files can be dragged from the desktop onto the canvas. Each becomes a
  selectable, movable, resizable image object at the drop point (multiple files
  cascade). PNG, JPEG, GIF, and WebP are supported. Image objects sit in a white
  card with uniform 8px padding, a hairline border, rounded corners, and a soft
  shadow so they fit alongside notes and shapes. The object's content box matches
  the image aspect ratio, and corner resizing scales the image proportionally
  instead of stretching it. Images persist and do not enter text editing on
  double-click.
- Rich text also supports left/center/right alignment, adding and removing
  hyperlinks, pasted images, and code blocks. Insert a code block from the `<>`
  button while editing, or create one directly from the command palette. Code
  blocks have line-number gutters, a language menu with Auto detection, and
  Prism syntax highlighting on the canvas. Code objects get a fixed 424px width
  and hug their line count in height, so the selection bounds match the code
  block while editing, because code objects use the same line-count-derived
  height in both view and edit mode. Code text and line numbers share the same
  font size and 19.375px line box, so long blocks stay vertically aligned. Trailing blank lines and whitespace are
  preserved exactly as typed. Plain text objects still auto-fit their width.
- Cmd/Ctrl+K opens a searchable command palette covering tools, inserting
  objects and code blocks, edit/history, view/zoom, theme/export, object
  alignment/colors, and connector style actions. The magnifier in the top bar
  opens the same palette.
- Light/dark canvas theme toggle in the top bar; the choice is stored locally.
- Text objects auto-fit their width live as you type. Dragging a resize handle
  switches that object to a fixed width that wraps.
- Objects snap to an 8px grid for drag, nudge, resize, creation, and text
  sizing. The drag preview snaps live, and connector endpoints follow.
- Click, Shift/Cmd-click, marquee, Cmd+A. Multi-selection moves and resizes as
  a group. Four corner handles resize, constant screen size at any zoom.
- The four midpoint anchors (N/E/S/W) are round connection points. Drag one
  onto another object to draw a connector. Edges follow moves and resizes live,
  survive reload, and support select, delete, and undo. Only the corners resize.
- Selecting a connector opens a floating, icon-only style menu: start/end caps
  (none, arrow, circle, diamond), solid/dashed line previews, six colors, and
  straight / curve / Z joint icons. Style changes survive reload and undo, and
  the menu stays open while you adjust it.
- In Z mode, a selected connector exposes blue endpoint dots, segment handles,
  and joint handles. Drag a segment perpendicular to move it (first/last
  segments add a dogleg), drag a joint to reshape, double-click a segment to
  merge it away, double-click a joint to simplify, and drag an endpoint dot to
  reattach it to another side or object. While dragging, coordinates snap to
  existing route points as well as the 8px grid, with a guide; aligning
  collinear runs merges them live. Path edits stay at 90°, persist, and undo.
- Arrow nudging (8px, Shift 80px), duplicate, copy/cut/paste, delete.
- Six-color palette in the selection toolbar, per object.
- Undo/redo for create, move, resize, text, color, delete, paste, duplicate.
- Local autosave (localStorage, key `uikit-board-v1`), restored on reload,
  including viewport. JSON export.
- Keyboard: `V` `H` `S` `R` `O` `D` `T`, Delete, Escape, arrows, Cmd/Ctrl+Z,
  Shift+Cmd/Ctrl+Z, Cmd/Ctrl+D, Cmd/Ctrl+C/X/V, Cmd/Ctrl+A, Space-drag.

## Not yet in P0

- Font size, typeface, alignment, and link editing UI.
- Drag-created area text (a click creates auto-width text; resizing sets width).
- Alignment guides and snapping between objects.
- Connector labels, open-arrow/triangle caps, obstacle-aware routing,
  self-connections, and copying connectors with an object.
- Resize from the keyboard; rotate/flip.
- Editable board title, JSON import, clear-board action.
- Full accessibility pass: object list, announcements beyond the behaviors,
  toolbar focus rules.
- A custom link editor (adding/removing links currently uses the browser
  prompt), and image objects pasted onto the canvas rather than into text.
- Agent bridge (`createAgent`, `snapshot`/`act`/`query`). Planned for P1 with
  confirmation on destructive actions.
- Selection toolbar does not flip when it would leave the viewport.
- Touch is functional but not tuned; desktop-first per the locked decisions.

## P1 next

Connector labels, more cap variants, and obstacle-aware routing; sections,
groups, align/tidy, z-order/lock; then the accessibility and agent layers.

## Known rough edges

- Rich-text width is measured from the sanitized HTML, so unusual pasted
  markup can measure slightly differently from the editor.
- Shape text overflow is clipped rather than showing an expand affordance.
- Connectors paint behind objects, so a short connector that is fully covered
  is hard to reselect. It is selected on creation, so Delete works immediately.
- Endpoint caps can be partly hidden where a connector meets an object, because
  the connector paints behind the object.
- The connector menu can overlap nearby objects on short edges.
- Custom Z waypoints are stored in world coordinates. Moving or resizing a
  connected object can reroute the path ends around them; the bends themselves
  stay put.
- Double-clicking a joint on a simple two-corner Z can reroute to another
  two-corner Z instead of reducing the bend count. Diagonal endpoints need at
  least two elbows to stay orthogonal.
- Short custom doglegs can produce dense, overlapping path handles.
- Pasted images are stored as data URLs in localStorage; large or numerous
  images can exhaust the storage quota.
- Code blocks are raw while editing and highlighted at render time; line
  numbers stay visible both while editing and on the canvas. The editor gutter
  is removed before saving, so numbers never enter the code itself.
- Code blocks keep a fixed width; long lines scroll horizontally rather than
  wrapping. Inserting a code block into an auto-width text object switches it to
  fixed width.
- Dark mode darkens the canvas/chrome but keeps the pastel object fills.
- Path-coordinate snapping wins over the 8px grid within 6 screen pixels, which
  makes merging easy but can feel sticky near unrelated bends.
- Duplicating or pasting objects does not duplicate their connectors yet.
- Autosave only runs on document changes and on page hide, so a pure pan is
  saved when the tab is hidden or closed, not on a timer.
- The flow canvas and the board share one build; `/` is flow, `/board` is the
  board, and neither is a router-heavy app.
