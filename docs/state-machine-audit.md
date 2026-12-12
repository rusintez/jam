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

### F3 — Open: timeout/abort can still publish a second assistant message

After `timeoutRuns` saves its timeout reply, the resumed `ask` path still calls
`publishAssistant`. The result can be two assistant messages for one user turn.
This is a product-visible cleanup, not a lost-board race. A follow-up should
return/capture the timeout message and skip the normal publish path.

### F4 — Open: stringly typed database statuses

`agent_runs.status`, `agent_activity.status`, and `agent_subagents.status` are
unconstrained `TEXT`. The TypeScript `AgentRunStatus` helps the application but
does not protect existing rows or SQL updates. Add a migration with a `CHECK`
constraint and map legacy values before enforcing it.

### F5 — Open: board interaction state has no single transition function

`BoardState` can represent combinations such as `connecting` plus `moving`, or
`editing` plus `lasso`. The pointer handlers currently clear fields manually.
The next quality step is an `IBoardInteraction` discriminated union:

```ts
type IBoardInteraction =
  | { mode: "idle" }
  | { mode: "moving"; ids: string[] }
  | { mode: "lasso"; ... }
  | { mode: "connecting"; ... }
  | { mode: "creating"; ... };
```

That makes illegal states unrepresentable and gives the reducer one place to
enforce cleanup.

### F6 — Fixed: duplicate blur listener removal

`board.ts` removed the `blur` listener twice in its cleanup. The duplicate call
was removed.

### F7 — Open: module-level touch state

`lastTouchTap` and `touchPanMode` live at module scope. They are safe for the
single mounted board but would leak between multiple board instances. Move them
into the primitive instance or expose them through the board API.

### F8 — Open: menu state is a set of independent booleans

The selection toolbar has `fontMenu`, `alignMenu`, `arrangeMenu`, `colorMenu`,
`codeMenu`, and `linkOpen`. Handlers close most siblings manually, but the type
does not require it. A single `activeMenu` union would remove a class of
overlap bugs.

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
