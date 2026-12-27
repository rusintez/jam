# Markdown notes

Sticky notes and text objects support an optional Markdown mode.

## Behavior

- Toggle Markdown from the selection toolbar (`M↓`) when one sticky or text object is selected.
- Markdown objects edit as source in a monospace textarea with a live
  rendered preview beside it.
- Leaving the editor renders the source into sanitized HTML on the canvas.
- Markdown source is stored in `BoardObject.markdown`; `html` stays the rendered
  cache and `text` stays plain text for search/agents.
- Switching an existing rich object into Markdown converts its HTML with
  Turndown. Switching back keeps the rendered HTML.
- Shapes, diamonds, and connector labels keep the existing rich-text path.
- Code blocks inside sticky/text remain supported.
- While editing Markdown, the rich-text toolbar is replaced by Markdown actions:
  bold, italic, inline code, and link. These edit the textarea selection instead
  of DOM ranges. Bulleted and numbered lists come from Markdown syntax (`- ` /
  `1. `) rather than toolbar buttons.

## Renderer

`marked` 18 renders CommonMark + GFM with hard line breaks. Output passes
through the same allowlist sanitizer as rich text.

Supported additions: headings, blockquotes, horizontal rules, tables, interactive
task-list checkboxes, fenced code with language classes, strikethrough.

## Quirks

- Raw HTML is sanitized; event attributes and scripts are removed.
- Remote Markdown images are rejected; `/api/assets/...` and base64 `data:image`
  sources are kept.
- The editor renders a live preview beside the source; the canvas commits on blur.
- Frontmatter, MDX/JSX, footnotes, and math are not supported.
- Task-list checkboxes are interactive; clicking one rewrites the matching `- [ ]` / `- [x]` source line and refits the note.
- Turndown conversion is lossy for unsupported rich-text styling.
- Invalid/empty Markdown still falls back to plain text/empty content.

## Benchmark

`bun run --filter @uikit/board benchmark:markdown`

400 parses of a mixed Markdown fixture on Node 24:

```text
marked 18      13.9 ms total   28,848 ops/s   8.1 MB/s
markdown-it 15 17.5 ms total   22,870 ops/s   6.4 MB/s
```

`marked` was selected for render throughput and smaller surface. `markdown-it`
remains a dev-only benchmark comparison.
