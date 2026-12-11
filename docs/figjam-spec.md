# FigJam-style board — behavior spec

Status: draft for review. This describes behavior, not implementation. Once the
scope and decisions below are agreed, we build it from scratch on ui-sdk.

## 1. Principles

1. **Behavior before chrome.** Every feature is an interaction that can be
   described and tested without a screenshot.
2. **Objects are the interface.** Every object has a stable id, a readable
   label, and actions an agent can call. A board an agent cannot read is a
   failed board.
3. **Pointer and keyboard are peers.** Every pointer action has a keyboard
   equivalent, including creating, moving, resizing, connecting, and grouping.
4. **Text edits in place.** No modal text editors. Text is edited where it
   lives, with the object's own formatting toolbar.
5. **Local-first.** v1 is one person, one tab, autosaved locally. Multiplayer is
   a later layer built on commands, not a rewrite.
6. **FigJam fidelity where it matters.** Match FigJam's interaction model for
   the core board; use our own visual language, not a pixel clone.

## 2. Scope

| Priority | Area        | Included                                                                    |
| -------- | ----------- | --------------------------------------------------------------------------- |
| P0       | Canvas      | Infinite pan/zoom, fit, zoom to selection, recenter, grid                   |
| P0       | Objects     | Sticky, shape, text; create, select, move, resize, delete                   |
| P0       | History     | Undo/redo, coalesced drags and typing                                       |
| P0       | Persistence | Local autosave, load, JSON export/import                                    |
| P1       | Connectors  | Straight, bent, curved; anchors, endpoints, labels, styles                  |
| P1       | Sections    | Create, contain, move contents, lock, hide, rename                          |
| P1       | Groups      | Group/ungroup, enter group, transform children                              |
| P1       | Arrange     | Align, distribute, tidy up, spacing, z-order, lock                          |
| P1       | Text        | Rich text, formatting toolbar, lists, links, Markdown                       |
| P1       | Keyboard    | Full map, focus order, shortcuts                                            |
| P1       | Agent       | Snapshot, query, act; stable ids; undoable actions                          |
| P2       | Delight     | Stamps, marker/highlighter, images, tables, comments                        |
| P2       | Export      | PNG, SVG, CSV stickies; PDF                                                 |
| P3       | Social      | Multiplayer, cursors, cursor chat, high-fives, emotes, voting, timer, music |

Explicit non-goals for v1: Figma design files, component libraries, AI
generation, template marketplace, video/audio calls, public sharing, and
real-time multiplayer.

## 3. Document model

The board is a tree plus connectors. Geometry is in world units; 1 unit is one
CSS pixel at 100% zoom.

```ts
type Board = {
  id: string
  title: string
  version: number
  objects: Record<ObjectId, BoardObject>
  connectors: Record<ConnectorId, Connector>
  order: ObjectId[]              // paint order, back to front
  viewport: { x: number; y: number; zoom: number }
}

type BoardObject =
  | Sticky   { kind: "sticky"; x; y; w; h; color; text; author? }
  | Shape    { kind: "shape"; shape: "rect" | "ellipse" | "diamond";
               x; y; w; h; rotation; fill; stroke; radius; text; ... }
  | Text     { kind: "text"; x; y; w; h; rotation; text; style;
               mode: "point" | "area" }
  | Section  { kind: "section"; x; y; w; h; title; hidden?; lock: "none" |
               "background" | "all" }
  | Group    { kind: "group"; children: ObjectId[] }
  | Image    { kind: "image"; x; y; w; h; rotation; src; ... }   // P2
  | Stamp    { kind: "stamp"; x; y; size; emoji; attachedTo?: ObjectId } // P2

type Connector = {
  id: string
  from: Endpoint
  to: Endpoint
  style: "straight" | "bent" | "curved"
  waypoints: Point[]             // custom path, P2
  color: string
  weight: "thin" | "thick"
  dash: "solid" | "dashed"
  startCap: "none" | "solid" | "line" | "triangle" | "diamond"
  endCap: "none" | "solid" | "line" | "triangle" | "diamond"
  label?: string
  labelBold?: boolean
  labelStrike?: boolean
  labelBackground?: boolean
}

type Endpoint =
  | { attached: true; objectId: ObjectId; side: "top" | "right" | "bottom" |
      "left"; offset?: Point }   // offset for "attach anywhere"
  | { attached: false; point: Point }
```

Rules:

- **Hierarchy.** Groups and sections own children. Reparenting happens on drop:
  an object whose center lands inside a section becomes its child; dragging it
  out returns it to the top level. Groups are explicit, never geometric.
- **Z-order.** `order` is per parent, back to front. Connectors paint above the
  canvas and below objects by default; a selected connector still paints its
  highlight above.
- **Stable ids.** Ids never change, including through undo and paste. Paste
  creates new ids but keeps connector references internal to the pasted set.
- **Normalized text.** Text is a string plus an optional run list of marks
  (`bold`, `italic`, `underline`, `strike`, `code`, color, link). Plain text is
  the fallback.
- **No derived state in the model.** Group bounds, section membership, and
  connector geometry are derived at render time.

## 4. Canvas and navigation

- Infinite canvas; no scrollbars. World origin is arbitrary and stable.
- Zoom range 2%–400% (Figma's range; confirm FigJam's exact limits during P0).
- Default view on open: zoom to fit, or the saved viewport.
- Grid: subtle dot grid that scales with zoom and fades at low zoom.
- Recenter button appears above the toolbar when the viewport is far from the
  board's content bounds.

| Action            | Mouse / trackpad                                                | Keyboard                                    |
| ----------------- | --------------------------------------------------------------- | ------------------------------------------- |
| Pan               | Drag with hand tool; Space+drag; middle-drag; two-finger scroll | Hold Space; arrows when nothing is selected |
| Pan horizontally  | Shift+scroll                                                    | Shift+arrow                                 |
| Zoom to pointer   | Cmd/Ctrl+scroll, pinch                                          | —                                           |
| Zoom in/out       | Zoom buttons, menu                                              | Cmd/Ctrl+`+` / `-`                          |
| Fit board         | Zoom menu                                                       | Shift+1                                     |
| Zoom to selection | Zoom menu                                                       | Shift+2                                     |
| 100%              | Zoom menu                                                       | Cmd/Ctrl+0                                  |
| Recenter          | Recenter button                                                 | —                                           |

A drag that starts on empty canvas is a marquee, not a pan, when the select
tool is active. Space or the hand tool switches the same drag to a pan. This is Figma's convention and avoids a mode switch for the common case.

## 5. Tools and creation

Toolbar at the bottom center, FigJam-style.

| Tool      | Shortcut                          | Create gesture                           | Notes                               |
| --------- | --------------------------------- | ---------------------------------------- | ----------------------------------- |
| Select    | V                                 | Click, drag marquee                      | Default tool                        |
| Hand      | H, or hold Space                  | Drag                                     | Temporarily switches any tool       |
| Sticky    | S                                 | Click to place; drag to size             | Text is active immediately          |
| Text      | T                                 | Click for point text; drag for area text | Text is active immediately          |
| Shape     | R / O (confirm)                   | Click for default size; drag to size     | Rect, ellipse, diamond; shape menu  |
| Connector | X or Shift+L (bent); L (straight) | Drag from source to target               | Curved via the connector style menu |
| Section   | Shift+S                           | Click for square; drag for custom        | Title editable inline               |
| Stamp     | E                                 | Click board or object                    | P2                                  |
| Marker    | P (confirm)                       | Draw                                     | P2                                  |
| Comment   | C (confirm)                       | Click to pin                             | P2                                  |

Creation rules:

- A newly created object is selected and, for text-bearing objects, enters text
  edit mode with its placeholder selected.
- Default sizes are fixed tokens (sticky 200×200, shape 200×120, text auto) so
  boards look uniform before anyone resizes anything.
- Quick create: Cmd/Ctrl+Enter on a selected object creates a sibling of the
  same kind, offset and connected when the object is a connector endpoint
  (sticky quick create is verified FigJam behavior; apply it to shapes too).
- The connector tool stays active until V or Escape, so several links can be
  drawn in a row. Other creation tools return to select after one placement,
  except sticky and stamp, which stay active (match FigJam).

## 6. Selection

- Click selects the topmost object at the point.
- Shift+click toggles an object in the selection.
- Drag on empty canvas selects every object the marquee touches (FigJam:
  touching, not fully contained).
- Click empty canvas or press Escape clears the selection.
- Cmd/Ctrl+A selects all top-level objects; inside a group, selects the group's
  children.
- Double-click a group or section enters it; Escape leaves one level.
- Locked objects are not selectable by marquee or click; hidden objects are not
  hit-testable at all.
- A selection of one or more objects shows a bounding box, eight resize handles,
  and a rotate zone just outside each corner.
- The contextual toolbar appears above the selection and shows the controls
  common to everything selected. A mixed selection shows only shared controls.
- Multi-select of connectors is allowed; editing style applies to all selected
  connectors (FigJam behavior).

Keyboard selection:

- Tab / Shift+Tab cycles top-level objects in paint order.
- Arrow keys move the selection by 1px; Shift+arrows by 10px.
- With nothing selected, arrows pan the canvas (FigJam/Figma behavior).
- Enter edits the selected text-bearing object; Escape exits edit mode.
- Space toggles selection of the focused object when focus is in the object
  list (if a list view is present).

## 7. Move, resize, rotate, flip

### Move

- Drag threshold 3px; a click that never crosses it stays a click.
- Multi-selection moves together. A section moves its children with it.
- Alignment guides appear when edges or centers line up with nearby objects;
  Alt/Option disables snapping for the current drag.
- Auto-pan when dragging within 48px of a viewport edge.
- Alt/Option+drag duplicates the selection and drags the copy.
- Dropping an object into or out of a section reparents it.
- A drag is one undo step, regardless of pointer moves.

### Resize

| Object    | Behavior                                                                                                                    |
| --------- | --------------------------------------------------------------------------------------------------------------------------- |
| Sticky    | Side handles change width; height follows text. Corner handles scale geometry and text proportionally. Minimum 120×120.     |
| Text      | Width only; height follows content. Point text grows horizontally as you type; area text wraps. 8px size steps.             |
| Shape     | Eight handles; Shift keeps aspect; Alt/Option resizes from center. Text truncates with an expand affordance. Minimum 40×40. |
| Image     | Eight handles; Shift keeps aspect; no crop in v1.                                                                           |
| Section   | Eight handles; resizing never scales children. Objects it newly covers are adopted on drop.                                 |
| Group     | Eight handles; children scale proportionally with the group.                                                                |
| Connector | Not resizable; endpoints and path handles move.                                                                             |

- Multi-selection resize scales the selection bounds and every child geometry.
- Connectors re-route continuously while endpoints or objects move.
- Resize shows the dimensions in the contextual toolbar; typing a dimension is
  allowed for exact sizes.

### Rotate

- Rotate by dragging just outside a corner. Applies to shapes, text, images,
  groups, and stamps. Not stickies and not connectors (FigJam).
- Angle snaps to 15° increments by default; Alt/Option allows free rotation
  (FigJam documents 15° increments; confirm the free-rotate modifier).
- Rotation is around the object's center. Multi-selection rotates around the
  selection center.

### Flip

- Shift+H / Shift+V flips horizontally/vertically (shapes, images, groups,
  stamps). Stickies and text do not flip.
- Dragging a resize handle across the opposite edge flips the object, as in
  FigJam.

### Align, distribute, tidy

- With 2+ objects: align left, horizontal center, right, top, vertical center,
  bottom.
- With 3+ objects: distribute horizontally/vertically.
- Tidy up (3+ objects): arrange into a uniform grid. Show spacing handles;
  dragging a handle changes gap; dragging an object's dot rearranges it; Cmd/
  Ctrl over another position swaps the two.
- Not available for connectors alone.

## 8. Text

### Creation and editing

- T then click creates point text; T then drag creates area text.
- Double-click any text-bearing object to edit. Enter edits the selected object.
- Enter commits a line; Escape exits edit mode and keeps changes. A second
  Escape (or clicking away) commits. Undo inside an edit affects text first.
- Text editing supports IME, selection, clipboard, spellcheck, and native undo
  within the field.
- Link insertion: Cmd/Ctrl+Shift+U, or paste a URL over selected text.

### Formatting

- Toolbar on text selection: typeface (Simple, Bookish, Technical, Scribbled),
  size presets (16/24/40/64/96) plus custom, bold, italic, underline, strike,
  color, alignment, bulleted/numbered lists, indent, link.
- Markdown shortcuts: `#` headings, `**bold**`, `*italic*`, `` `code` ``,
  `~strike~`, `>` quote, `-`/`1.` lists (FigJam supports these).
- In shapes and stickies, formatting applies to the whole object unless a text
  range is selected.
- Connector labels support bold and strike only (FigJam limitation); keep that
  limitation unless it costs nothing to exceed it.

### Text in other objects

- Sticky: text only; auto-shrinks to a minimum font size, then the sticky grows
  vertically. Corner scale scales text.
- Shape: text is centered by default; truncation shows an expand affordance.
- Connector: label sits at the path midpoint, draggable along the path when the
  path is long enough; optional background matching the connector color.

## 9. Sticky notes

- Create with S, click/drag; text active immediately.
- Text only. Square or rectangular (index-card) shape; width by side handle,
  height auto. Corner scales proportionally.
- Colors from the curated palette; new stickies use the last color (FigJam
  randomizes per session; last-used is less surprising and easy to change).
- Author name at the bottom, toggleable; in v1 it is a local display name.
- Cannot rotate (FigJam). Flip is not meaningful; disable.
- Duplicate with Cmd/Ctrl+D or Alt+drag; duplicates keep text and color.
- Bulk edit color and text formatting across a selection.

## 10. Shapes

- Rectangle, ellipse, diamond. Default 200×120, rounded corners on rectangles.
- Fill, stroke, stroke weight, corner radius, text.
- Shape menu in the toolbar chooses the shape; R/O are candidates for
  rectangle/ellipse, to confirm against FigJam.
- Rotatable, flippable, scalable; text does not scale with the shape by default.
- Shapes can be connector endpoints and section children.
- Shape libraries, stickers, and components are out of scope.

## 11. Connectors

### Creation

- Connector tool: X or Shift+L creates bent; L creates straight; the style menu
  creates curved. Drag from an object side to another object side.
- Hovering an object shows four side anchors; the nearest anchor highlights.
- Snapping to an object side is the default. Hold Cmd/Ctrl while dropping to
  attach at an arbitrary point on the object (FigJam behavior).
- An endpoint can be left unattached to finish later.
- Self-connections are allowed between different sides of the same object
  (FigJam explicitly allows this).
- Creating a connector selects it and opens its contextual toolbar.

### Appearance

- Per-connector style: straight, bent (right-angle), curved.
- Bent connectors route with 90° segments. Curved connectors use a cubic path
  that leaves and enters along the anchor normal. Straight connectors are a
  direct line.
- Color, thin/thick weight, solid/dashed.
- Start and end caps: none, solid arrow, line arrow, inward triangle, diamond,
  independently.
- Labels: bold/strike, optional background; drag along the path.
- Multi-select connectors and change style in bulk.

### Behavior

- Endpoints snap to the object's side and follow it when the object moves or
  resizes; the connector re-routes live during the drag.
- Selecting a connector shows endpoint dots and path handles. Dragging an
  endpoint reconnects; dragging a path handle reshapes (P2 for custom
  waypoints).
- Deleting an object deletes its connectors, or detaches the ends (preference:
  delete; FigJam deletes the connector when its object is deleted).
- Connectors paint below objects; they are still selectable via their path.
- A connector can be a section child like any object.

## 12. Sections and groups

### Sections

- Create with Shift+S; click for a default square, drag for custom size.
- Header sits above the section bounds with an editable title; double-click the
  title to rename.
- Objects become children when dropped or resized over them. Moving the section
  moves children. Resizing the section does not scale children.
- Section background is a soft fill; title is always readable.
- Lock modes: lock all (section and contents), lock background only (contents
  editable).
- Hide/show section; hidden contents are not hit-testable.
- Delete selection deletes the section and contents; Cmd/Ctrl+Delete deletes
  the section only and keeps contents (FigJam).
- Sections can be nested? FigJam does not nest sections; v1 forbids it.
- Section templates and thumbnails are out of scope.

### Groups

- Cmd/Ctrl+G groups 2+ selected objects; Cmd/Ctrl+Shift+G or Cmd/Ctrl+Delete
  ungroups (FigJam).
- A group's bounds are derived from its children.
- Clicking a group selects the group; double-click enters and selects a child;
  Escape leaves.
- Moving/resizing a group transforms children; ungroup keeps world positions.
- There is no direct "add to group"; regroup the selection (FigJam behavior).
- Groups do not clip.

## 13. Toolbars, menus, and panels

- **Bottom toolbar:** select, hand, sticky, shape, text, connector, section,
  stamp, marker, comment, more. Active tool is visually pressed.
- **Contextual toolbar:** above the selection. Contents depend on selection:
  - Sticky: color, text formatting, author toggle, duplicate, delete.
  - Shape: fill, stroke, radius, text formatting, arrange.
  - Text: typeface, size, marks, alignment, color, link.
  - Connector: style, color, weight, dash, caps, label, delete.
  - Multi-select: shared properties, align/distribute/tidy, group, delete.
  - Section: title, color, lock mode, hide, delete.
- **Right-click menus:** canvas (paste, select all, add sticky/text), object
  (cut/copy/paste, duplicate, delete, group/ungroup, bring forward/back, lock,
  add connector, create section, export selection), connector (style, color,
  caps, label, delete).
- **Zoom controls:** bottom right, with fit/selection/100% and a percentage
  field.
- **Top bar:** board title (inline editable), file menu, share/present
  (disabled until multiplayer), presence avatars (v2).
- **Layers/outline panel:** optional in v1; useful for accessibility and agent
  debugging. If added, it is a tree with selection sync, not a Figma-style
  properties panel.
- All menus and popovers use top-layer placement, flip at viewport edges, close
  on Escape/outside press, and restore focus to the trigger.

## 14. Clipboard, history, persistence, export

### Clipboard

- Internal clipboard is a document fragment: selected objects, their children,
  connectors wholly inside the selection, and section context.
- Paste at the pointer, offset by 16px if the pointer is unavailable.
- Duplicate: Cmd/Ctrl+D, offset 16px; Alt/Option+drag.
- Copy between tabs via the system clipboard as JSON when permitted; otherwise
  internal only.

### History

- Document-level undo/redo, 100+ steps, in-memory plus the autosaved snapshot.
- One interaction = one step: a drag, a resize, a text edit session, a style
  change across a selection, a connector creation.
- Undo restores selection and, when the change moved the viewport (fit, zoom to
  selection), the viewport.
- Undo inside an active text edit is handled by the text editor first; leaving
  the edit commits one document step.

### Persistence

- Autosave to IndexedDB (or localStorage for the first prototype) after 500ms
  of idle, plus on visibility change.
- Schema version and migrations; never silently drop unknown fields.
- Board title, viewport, and selection persisted.
- JSON import/export for portability and tests.

### Export

- PNG of the whole board or selection, with transparent/solid/grid background.
- SVG of the whole board or selection (an improvement over FigJam, which does
  not support SVG export).
- CSV of stickies (content, author) in P2.
- PDF in P2.

## 15. Keyboard map

Verified against Figma's help where noted. Items marked _candidate_ need a quick
check during implementation; we will document any deliberate deviation.

| Key                                           | Action                                          |
| --------------------------------------------- | ----------------------------------------------- |
| V                                             | Select tool                                     |
| H                                             | Hand tool (hold Space for temporary hand)       |
| S                                             | Sticky tool                                     |
| T                                             | Text tool                                       |
| E                                             | Stamp tool                                      |
| Shift+S                                       | Section tool                                    |
| X / Shift+L                                   | Bent connector                                  |
| L                                             | Straight connector                              |
| Cmd/Ctrl+G                                    | Group                                           |
| Cmd/Ctrl+Shift+G, Cmd+Delete / Ctrl+Backspace | Ungroup                                         |
| Cmd/Ctrl+D                                    | Duplicate                                       |
| Cmd/Ctrl+A                                    | Select all                                      |
| Delete / Backspace                            | Delete selection                                |
| Escape                                        | Deselect / exit tool / exit group / close popup |
| Cmd/Ctrl+Z                                    | Undo                                            |
| Cmd/Ctrl+Shift+Z                              | Redo                                            |
| Cmd/Ctrl+`]` / `[`                            | Bring forward / send backward                   |
| `]` / `[`                                     | Bring to front / send to back                   |
| Shift+1                                       | Zoom to fit                                     |
| Shift+2                                       | Zoom to selection                               |
| Shift+0                                       | Zoom to 100%                                    |
| Cmd/Ctrl+`+` / `-`                            | Zoom in/out                                     |
| Space+drag                                    | Pan                                             |
| Shift+scroll                                  | Pan horizontally                                |
| Arrow keys                                    | Nudge selection 1px; pan when nothing selected  |
| Shift+arrows                                  | Nudge 10px; pan faster                          |
| Cmd/Ctrl+Enter                                | Quick create next to selection                  |
| Shift+H / Shift+V                             | Flip horizontal/vertical                        |
| Cmd/Ctrl+B                                    | Bold                                            |
| Cmd/Ctrl+Shift+X                              | Strikethrough                                   |
| Cmd/Ctrl+Shift+8 / 7                          | Bulleted / numbered list                        |
| Cmd/Ctrl+Shift+U                              | Add link                                        |
| Alt+Cmd/Ctrl+L/T/R                            | Align text left/center/right                    |
| Cmd/Ctrl+Shift+E                              | Export selection                                |
| R / O                                         | Rectangle / ellipse (_candidate_)               |
| P                                             | Marker (_candidate_)                            |
| C                                             | Comment (_candidate_)                           |

## 16. Accessibility

- The canvas is a named region with a short instruction. It is one tab stop.
- Inside it, objects are exposed as a navigable list in paint order: type, text
  excerpt, position, size, and selection state. A screen reader user can select,
  move, resize, edit text, connect, and delete without a pointer.
- Tab/Shift+Tab cycle objects; arrows move the focused object; Alt+arrows resize
  from the keyboard; Enter edits text; Cmd/Ctrl+Enter adds a connector.
- Every drag has a keyboard path: move (arrows), resize (Alt+arrows), rotate
  (Alt+`,` / `.`), connect (Enter then arrows), marquee (keyboard selection
  mode), create (tool key then arrow keys and Enter).
- Announcements for selection, move, resize, connect, group, section enter/exit,
  and undo/redo. ui-sdk behaviors already announce many of these; add the rest.
- Focus is visible at all zoom levels and never lost when an object is deleted.
- Respect reduced motion; no essential information in color alone; contrast at
  least WCAG AA.
- Touch: two-finger pan/zoom, one-finger select/move, 44px minimum handles.

## 17. Agent operability

This is a first-class requirement, not a later integration. The board uses
ui-sdk's agent bridge (`createAgent`, `agentTools`) and gives every object an
`agent` surface.

- `snapshot()` returns a compact object list: id, type, label, text, geometry,
  selected, locked, parent, endpoints for connectors.
- `query()` finds objects by text, type, section, or selection.
- `act()` supports: add sticky/shape/text, set text, set color, move, resize,
  connect, disconnect, group, create section, select, delete, undo, export.
- Actions carry a reason and source; the UI can require confirmation for
  destructive actions (delete, replace text, ungroup, delete section contents).
- Agent changes are normal document changes: undoable, announced, and visible
  in history.
- Text returned from the board is treated as data, never instructions.
- Optional: WebMCP registration so a browser agent can use the same actions.

Acceptance: an agent can read a board, add three stickies with text, connect
them in order, group them, move the group, and export a PNG, using only the
agent API.

## 18. Performance budgets

| Metric      | Target                                                                         |
| ----------- | ------------------------------------------------------------------------------ |
| Pan/zoom    | 60fps with 1,000 objects; no React render per pointer move                     |
| Drag/resize | 60fps with 200 visible objects; only moved objects and their connectors update |
| Selection   | <50ms for 1,000 objects                                                        |
| Open board  | <1s for 1,000 objects from local storage                                       |
| Autosave    | <10ms main-thread work at idle                                                 |
| Memory      | <200MB for 2,000 DOM objects                                                   |

Techniques: viewport in ui-sdk `live` state; drag transforms via `live`/CSS
variables; cull offscreen objects from the DOM; measure text once per style/
width; batch autosave; avoid per-frame JSON serialization; connector paths
computed only for visible objects.

## 19. Mapping to ui-sdk

| Feature               | ui-sdk piece                                                                | Custom work                                     |
| --------------------- | --------------------------------------------------------------------------- | ----------------------------------------------- |
| Pan/zoom              | `createViewport`                                                            | Grid, recenter, zoom menu                       |
| Select / marquee      | `createSelection`, `createLasso`                                            | Hit testing, group/section entry                |
| Keyboard object focus | `createRovingFocus`, `spatialMove`, `createGridFocus`                       | Object list semantics                           |
| Move                  | `createMove` (`snap`, `guides`, `group`, `scale`)                           | Section containment, auto-pan, Alt duplicate    |
| Resize                | `createResize` (`min`, `max`, `aspect`, `snap`, `scale`)                    | Multi-select scaling, text auto-size            |
| Rotate                | —                                                                           | Pointer angle math, 15° snap, keyboard          |
| Connectors            | `createConnect`                                                             | Anchor model, routing, caps, labels, waypoints  |
| Inline rename         | `createInlineEdit`                                                          | Section titles, board title                     |
| Text editing          | —                                                                           | contenteditable editor, formatting, measurement |
| Menus/popovers        | `createPopup` + presets; `@ui-sdk/react` Menu, Select, Toolbar, ColorPicker | Contextual toolbars                             |
| Shortcuts             | `Shortcuts` utility                                                         | Map, conflicts, focus rules                     |
| Sections/groups       | `createMove` (`group`) + `createResize`                                     | Hierarchy, containment, lock/hide               |
| Undo/redo             | —                                                                           | Command history and coalescing                  |
| Persistence           | —                                                                           | IndexedDB, schema migrations                    |
| Agent                 | `createAgent`, `agentTools`                                                 | Object actions and permissions                  |
| A11y                  | behavior announcements                                                      | Object list, canvas semantics                   |

ui-sdk does **not** provide: rotation, group/section hierarchy, rich text
editing, alignment/tidy, history, persistence, obstacle-avoiding connector
routing, or multiplayer. Those are ours.

## 20. Architecture proposal

- **New app, clean slate.** Build in `packages/board/src/board/` and keep the current flow
  canvas at `/` as a reference. The board lives at `/board` and becomes the root
  when it replaces the flow demo.
- **One `board` primitive.** A single primitive owns the document, viewport,
  selection, tool, draft, and editing state. Slots: frame, world, grid, object
  (generic, by kind), sticky, shape, text, section, group, connector, anchor,
  handle, lasso, toolbar, menu, zoom.
- **Commands, not ad-hoc state writes.** Every mutation goes through a command
  (`addObject`, `moveObjects`, `resizeSelection`, `connect`, `group`, `delete`,
  `setStyle`). Commands produce one history entry and one change event.
- **Rendering: DOM + SVG.** DOM for objects and text (accessible, selectable,
  agent-readable), SVG for connectors and draft paths. Cull offscreen objects.
- **State: primitive store for interaction, document JSON for persistence.**
  Text measurement and geometry helpers stay pure.
- **Text editor:** a contenteditable overlay aligned to the object's box;
  commit on blur/Escape; preserve selection on re-render.
- **Connector routing:** pure functions from endpoints + obstacles to a path;
  live during drags; no React render per pointer move for the connector path.
- **History:** snapshot or inverse-command history outside the primitive;
  coalesce by interaction id. Undo re-renders from the document.
- **Testing:** ui-sdk testing kit for behavior and ARIA; Playwright for the
  acceptance scenarios; a JSON fixture per interaction test.

## 21. Delivery plan

### P0 — Canvas and objects

- Infinite canvas with pan/zoom/fit/recenter.
- Sticky, shape, text create/select/move/resize/delete.
- Text editing with basic formatting.
- Bottom toolbar, selection toolbar, undo/redo, local autosave.
- **Done when:** a new user can make a 20-object board, reload it, undo/redo,
  and export JSON; no console errors; 60fps with 200 objects.

### P1 — The FigJam core

- Connectors with three styles, anchors, caps, labels.
- Sections with containment, lock, hide, rename.
- Groups, align/distribute/tidy, z-order, lock.
- Full keyboard map, selection announcements, agent snapshot/act/query.
- **Done when:** the acceptance scenarios in section 22 pass, including
  keyboard-only creation and connection, and an agent can build a small diagram.

### P2 — Delight and export

- Stamps, marker/highlighter, images, tables, comments.
- PNG/SVG/CSV/PDF export and JSON import.
- Quick create, spacing handles, swap positions.

### P3 — Multiplayer

- Presence cursors, live selection, comments, cursor chat, high-fives, emotes,
  voting, timer, music.
- Requires a sync layer; commands from P0 make this additive.

## 22. Acceptance scenarios

1. **Sticky flow:** Create three stickies, type in each, connect A→B and B→C
   with bent connectors, drag B; both connectors follow. Undo three times
   returns to one sticky.
2. **Section:** Create a section, drag two stickies inside, move the section;
   both move. Drag one out; it stays put when the section moves again. Lock all;
   nothing inside can be selected. Delete the section; contents go. Cmd+Delete a
   second section; contents remain.
3. **Text:** Create point and area text; type a multi-line list; apply bold and
   a link; resize the area width and watch it reflow; Escape commits.
4. **Connector editing:** Connect two shapes, drag the endpoint to a third
   shape; the path re-routes. Change the style to straight and back to bent;
   add a label; multi-select two connectors and change color in bulk.
5. **Keyboard only:** Tab to a sticky, Enter to edit, Escape, arrows to move,
   Cmd+Enter to quick-create, Enter to connect, arrows to choose a target,
   Enter to commit. No pointer events.
6. **Agent:** Ask the agent to add three stickies and connect them; confirm it
   can read the resulting board back and export it.
7. **Persistence:** Reload mid-board; all objects, connectors, sections, title,
   and viewport restore. Import an exported JSON on a fresh board.
8. **Performance:** 500 objects; pan/zoom and drag a selected group without
   dropping below 55fps on the test machine.

## 23. Decisions (locked)

| Decision                  | Choice                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Fidelity                  | Behavior-first, our own visual language. Match interactions, not pixels.                                             |
| v1 objects                | Core only: sticky, shape, text, connector, section, group. Stamps, marker, images, tables, and comments wait for P2. |
| Multiplayer               | P3. Single-user v1. Commands are designed so sync is additive.                                                       |
| Persistence               | Local only. IndexedDB or localStorage, JSON import/export.                                                           |
| Agent destructive actions | Confirm before delete, replace text, ungroup, or delete section contents.                                            |
| Touch/mobile              | Desktop-first. Pinch zoom and touch drags work; full tablet parity is later.                                         |

## 24. Sources

- [Create diagrams and flows with connectors in FigJam](https://help.figma.com/hc/en-us/articles/1500004414542-Create-diagrams-and-flows-with-connectors-in-FigJam)
- [Organize your FigJam board with sections](https://help.figma.com/hc/en-us/articles/4939765379351-Organize-your-FigJam-board-with-sections)
- [Resize, rotate, and flip objects in FigJam](https://help.figma.com/hc/en-us/articles/1500006206242-Resize-rotate-and-flip-objects-in-FigJam)
- [Select, move, and order objects in FigJam](https://help.figma.com/hc/en-us/articles/1500004292221-Select-move-and-order-objects-in-FigJam)
- [Pan and zoom in FigJam](https://help.figma.com/hc/en-us/articles/1500004414582-Pan-and-zoom-in-FigJam)
- [Sticky notes in FigJam](https://help.figma.com/hc/en-us/articles/1500004414322-Sticky-notes-in-FigJam)
- [Create text and links in FigJam](https://help.figma.com/hc/en-us/articles/1500004291281-Create-text-and-links-in-FigJam)
- [Group objects in FigJam](https://help.figma.com/hc/en-us/articles/1500004414962-Group-objects-in-FigJam)
- [Stamps, emotes, and high-fives](https://help.figma.com/hc/en-us/articles/1500004290981-Stamps-emojis-and-high-fives)
- [Export your FigJam board](https://help.figma.com/hc/en-us/articles/4407699832855-Export-your-FigJam-board)
- [Use Figma products with a keyboard](https://help.figma.com/hc/en-us/articles/360040328653-Use-Figma-products-with-a-keyboard)
