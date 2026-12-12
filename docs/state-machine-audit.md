# State-machine and correctness audit

Date: 2026-12-12

## Summary

The codebase has several intentional implicit state machines. The highest-risk
ones are cloud-save synchronization and agent-run lifecycles; both carried
terminal-state races that could lose work or misreport a run. Those races are
fixed in this change and modeled with TLA-ts.

The remaining risk is concentrated in two areas:

1. Board interaction state is spread across many nullable fields, so illegal
   combinations are possible even though the normal pointer handlers clear the
   right fields.
2. Agent and activity statuses are strings at the database boundary, so typoed
   or terminal values are not rejected by the schema.

## Inventory

| Machine                    | Representation                                                                                            | Risk   |
| -------------------------- | --------------------------------------------------------------------------------------------------------- | ------ |
| Board interaction          | `BoardState` nullable `creating`, `moving`, `lasso`, `connecting`, `reconnecting`, `editing`, plus `tool` | Medium |
| Cloud sync                 | `cloudStatus` plus `cloudRev`, `saveInFlight`, `pendingSave`, `conflictRef`, retry refs                   | High   |
| Agent run                  | `agent_runs.status`; now `AgentRunStatus` in [agent.ts](../packages/api/src/agent.ts)                     | High   |
| Agent activity / subagents | `agent_activity.status`, `agent_subagents.status` strings                                                 | Medium |
| Comment threads            | `comment_threads.resolved_at` and message rows                                                            | Low    |
| Notifications              | `notifications.read_at`                                                                                   | Low    |
| OAuth login                | signed `uikit_oauth_state` cookie                                                                         | Low    |
| Auth session               | D1 session row plus HttpOnly cookie                                                                       | Low    |
| Board overlays             | independent `useState` booleans for menus and panels                                                      | Low    |
| Export/image search        | `exporting`, search status, single-flight ref                                                             | Low    |
| Touch interaction          | module-level `lastTouchTap`, `touchPanMode`                                                               | Low    |

## Findings

### F1 — Fixed: a conflict could merge the wrong local snapshot

`flushSave` sent a snapshot, then a user could edit before the request failed.
The catch path persisted and merged `pending.snapshot` (the snapshot from when
the save started), not the current local state. On a `409`, that could replace
the newer local edits with the stale in-flight version during recovery.

Fix in [BoardApp.tsx](../packages/board/src/board/BoardApp.tsx):

- persist `stateRef.current` on failure;
- re-read `stateRef.current` after the latest remote snapshot loads and merge
  that version;
- keep the in-flight snapshot only for the successful-save bookkeeping.

The TLA model now checks that saves are serialized and that an error state keeps
pending work.

### F2 — Fixed: abort/timeout status was overwritten by the resumed run

`timeoutRuns` set an `agent_runs` row to `timeout`; the still-resuming `ask`
path later called `finishRun(..., "error")` and overwrote it. Abort had a similar
gap and only emitted an `aborted` event without updating the run row.

Fix in [agent.ts](../packages/api/src/agent.ts):

- `finishRun` only transitions a row from `running`;
- abort marks every running run `aborted` before the prompt path resumes;
- terminal statuses are preserved for timeout, abort, and recovery.

A temporary pre-fix TLA model reproduced the abort overwrite in four steps. The
committed model now verifies that abort and timeout are final.

### F3 — Fixed: timeout/abort could publish a second assistant message

`finishRun` now reports whether it actually transitioned a running row. If the
row was already terminal, `ask` reuses the latest assistant message after the
user turn instead of publishing another one. If no message exists (for example,
a user abort), it still publishes the normal stopped response.

### F4 — Partly fixed: stringly typed database statuses

`agent_runs.status` is now a TypeScript union and new Durable Object databases
use a `CHECK` constraint. Existing Durable Object tables still need a migration
if the constraint should be enforced retroactively. `agent_activity.status` and
`agent_subagents.status` remain unconstrained.

### F5 — Partly fixed: board interaction has an explicit union projection

`BoardState` can still represent combinations such as `connecting` plus
`moving`, because the ui-sdk primitives own the `moving`, `settling`, `lasso`,
and `connecting` draft slots. A single `boardInteraction()` projection now
returns the active `IBoardInteraction` discriminated union and is exposed as
`data-interaction` on the board root. The remaining step is to replace the
backing slots once the primitives support a composed interaction slot:

```ts
type IBoardInteraction =
  | { mode: "idle" }
  | { mode: "moving"; ids: string[] }
  | { mode: "lasso"; ... }
  | { mode: "connecting"; ... }
  | { mode: "creating"; ... };
```

Until then, illegal combinations are normalized by projection priority and the
slot cleanup remains in the pointer handlers.

### F6 — Fixed: duplicate blur listener removal

`board.ts` removed the `blur` listener twice in its cleanup. The duplicate call
was removed.

### F7 — Open: module-level touch state

`lastTouchTap` and `touchPanMode` live at module scope. They are safe for the
single mounted board but would leak between multiple board instances. Move them
into the primitive instance or expose them through the board API.

### F8 — Fixed: menu state is now one active union

The selection toolbar now has one `ToolbarMenu` value instead of six booleans.
Opening a menu or link editor closes the previous one, and re-clicking the same
menu closes it. The transition is covered by
[`toolbar-menu.test.ts`](../packages/board/tests/toolbar-menu.test.ts).

## Quality gates

Local gates are `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`,
and `pnpm build`. `pnpm verify` runs all five.

CI is defined in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) and
runs `pnpm verify` plus `pnpm test:coverage` on every push to `main` and every
pull request. It uses Node 24 and the pinned pnpm version, with read-only
repository permissions and no Cloudflare secrets.

Lint is strict and fails on any warning. Board coverage has a floor of 85%
statements, 70% branches, 92% functions, and 87% lines; this is a baseline, not
a claim that every visual branch of the large canvas primitives is covered.

## TLA-ts assessment

`tla-ts` is useful for these machines because both fit in finite state and the
important properties are local invariants. It is not a good fit for the full
React/Worker codebase yet:

- types are finite (numbers are bounded; objects are small);
- async network and Durable Object storage are outside the model;
- the quoted Node 26 requirement is newer than this workspace's Node 24, though
  the current `tla` CLI ran successfully here;
- the tool is still early (`0.0.21` was used for this audit).

Recommendation: keep the two models as design checks, run them manually, and
pin a `tla` dev dependency only if they become part of CI. Do not replace the
existing unit/integration tests with TLA models.

```bash
npx --yes tla specs/cloud-sync.tla.ts
npx --yes tla specs/agent-run.tla.ts
```

Current results: both models complete with no invariant violations (16 and 14
reachable states respectively).
