# Board Wire Format v1

Compact JSON brief + delta for Pi Durable. The wire is **agent context**, not
board persistence. DocDO remains authoritative.

## Why

The current client sends the entire board snapshot in every user prompt. It is
expensive, truncated, and still omits code bodies.

The wire sends:

- a small board brief on every prompt
- only changes since the agent's previous prompt
- code metadata, never code bodies
- an outline on first prompt or when a delta cannot be trusted

## Envelope

```json
{
  "v": 1,
  "r": 44,
  "b": 41,
  "title": "Launch plan",
  "n": 31,
  "e": 18,
  "sel": ["o12"],
  "vp": [0, 0, 1],
  "d": {
    "title": ["Launch", "Launch v2"],
    "o": [],
    "e": []
  }
}
```

| Field   | Meaning                             |
| ------- | ----------------------------------- |
| `v`     | wire version, currently `1`         |
| `r`     | current board revision              |
| `b`     | base revision the delta starts from |
| `title` | current board title                 |
| `n`     | object count                        |
| `e`     | connector count                     |
| `sel`   | selected object IDs                 |
| `vp`    | viewport `[x, y, zoom]`             |
| `d`     | delta or reset outline              |

## Delta

```json
{
  "reset": false,
  "title": ["Old title", "New title"],
  "o": [
    ["+", "o31", "s", [120, 80], [200, 120], "New step", "#fef3c7"],
    ["~", "o12", { "x": 140, "y": 90, "text": "Ship" }],
    ["-", "o9"],
    ["~", "o18", { "code": { "lang": "ts", "lines": 42, "h": "9f3a" } }]
  ],
  "e": [
    ["+", "e7", "o12", "o13", "depends"],
    ["~", "e3", { "label": "retry" }],
    ["-", "e4"]
  ]
}
```

### Object rows

Add:

```json
["+", id, kind, [x, y], [width, height], text, color?, textColor?, align?, fontSize?, code?]
```

Update:

```json
["~", id, { "changed": "fields only" }]
```

Remove:

```json
["-", id]
```

Kind codes:

| Code | Kind       |
| ---- | ---------- |
| `s`  | sticky     |
| `r`  | rect       |
| `e`  | ellipse    |
| `d`  | diamond    |
| `t`  | text       |
| `c`  | code block |
| `i`  | image      |

### Group rows

Add:

```json
["+", id, ["o1", "o2", "o3"]]
```

Update:

```json
["~", id, { "objectIds": ["o1", "o2"] }]
```

Remove:

```json
["-", id]
```

### Connector rows

Add:

```json
["+", id, fromId, toId, label?, join?]
```

Update:

```json
["~", id, { "label": "...", "from": {}, "to": {}, "join": "..." }]
```

Remove:

```json
["-", id]
```

## Code blocks

Code is a text object with metadata:

```json
{
  "lang": "ts",
  "lines": 42,
  "h": "9f3a"
}
```

Rules:

- code body is never in the wire
- add/update rows include `code` metadata only
- text preview may contain the first 300 characters
- body is fetched with:

```ts
board_code({ id: "o18", startLine: 1, endLine: 80 });
```

- `h` is a stable 8-character hash of the canonical code text
- language comes from the board's code class, defaulting to `plain`
- code reads are line-paged: 80 lines default, 120 maximum, 8k characters

## Reset

```json
{
  "v": 1,
  "r": 44,
  "b": 0,
  "title": "Launch plan",
  "n": 3,
  "e": 2,
  "sel": [],
  "vp": [0, 0, 1],
  "d": {
    "reset": true,
    "o": [
      ["+", "o1", "s", [100, 100], [200, 120], "Client", "#fef3c7"],
      ["+", "o2", "r", [400, 100], [180, 90], "API"],
      [
        "+",
        "o3",
        "c",
        [400, 300],
        [360, 220],
        "worker.ts",
        "#111827",
        null,
        null,
        null,
        { "lang": "ts", "lines": 64, "h": "a81c" }
      ]
    ],
    "e": [
      ["+", "e1", "o1", "o2", "HTTPS"],
      ["+", "e2", "o2", "o3", "jobs"]
    ],
    "g": []
  }
}
```

Use reset when:

- first prompt for a new agent session
- `b` is missing
- revision gap is too large
- more than 50 objects/connectors changed
- board was restored from a version
- snapshot hash does not match

Reset outline caps:

- 40 objects
- 40 connectors
- 40 groups
- 300 characters per text preview
- no code bodies

## Revision model

DocDO increments a board revision on every mutation.

BoardAgent stores:

```text
last_prompt_rev
last_prompt_hash
```

On each prompt:

1. Read current DocDO snapshot and revision.
2. Compare `last_prompt_rev` with current.
3. If safe, build a delta from the normalized change rows.
4. If not safe, build a reset outline.
5. Store the delivered revision as `last_prompt_rev`.

The agent must not receive changes twice. If a run fails before delivery, keep
the previous `last_prompt_rev`.

## Logical store

```sql
board_objects (
  id, kind, text, preview, color, text_color, align, font_size,
  x, y, width, height, code_language, code_lines, code_hash,
  updated_rev, deleted_rev
)

board_connectors (
  id, from_id, from_side, to_id, to_side, join, label,
  updated_rev, deleted_rev
)

board_code (
  object_id, language, line_count, hash, body, updated_rev
)
```

Deltas are queries over `updated_rev > last_prompt_rev OR deleted_rev > last_prompt_rev`.

The v1 implementation currently stores one canonical snapshot JSON row in
`agent_board_state` and computes deltas in memory. The tables above are the
logical target for large-board indexing; they are not required for correctness
yet.

## Tools

```ts
board_outline({ limit?: number })
board_read({ ids?: string[], fields?: string[] })
board_code({ id: string, startLine?: number, endLine?: number })
board_search({ query: string, kinds?: string[], limit?: number })
board_region({ x, y, width, height, limit?: number })
board_comments({ resolved?: boolean })
```

The brief is automatic. Detail is on demand.

## Subagents

Pass:

- current board revision
- compact brief
- delta since the parent's last prompt
- the same board tools

Do not copy the full board or full code bodies into a child prompt.

## Token budget

| Case                    | Approx           |
| ----------------------- | ---------------- |
| no changes              | 100–180 tokens   |
| 10 changed objects      | 300–600 tokens   |
| code metadata per block | 15–25 tokens     |
| one code read           | 600–1,200 tokens |
| first outline           | 800–1,500 tokens |

## Implementation notes

- Wire schema and encoder: `packages/protocol/src/board-wire/index.ts` (split by concern in `packages/protocol/src/board-wire/`)
- Pipe codec: `packages/protocol/src/board-codec.ts` (experimental)
- Tests: `packages/protocol/tests/board-wire.test.ts`
- `add_sticky` now accepts optional `width` and `height`.
- `encodeBoardWire()` accepts current snapshot, optional previous snapshot,
  revision, base revision, selection, viewport, and a reset outline limit
  (default 40).
- `parseBoardWire()` validates untrusted wire input with Zod.
- Groups are included in v1 as `d.g` rows and `board_outline` output.
- The wire is lossy for full text over 300 characters by design.
