# State-machine and architecture audit

Date: 2026-12-15

## Summary

The codebase has several intentional implicit state machines. The highest-risk
ones have explicit projections, typed statuses, guarded transitions, or TLA-ts
models. No critical correctness defect was found in the latest audit pass.

Remaining risk is concentrated in:

1. Cloud-save synchronization, which still coordinates many mutable refs across
   async transitions.
2. Board interaction state, which is projected into a clean union even though
   the backing primitive slots remain independent nullable fields.
3. Duplicated structural slot API/state contracts between render/flow code and
   the real primitives.
4. Thin type-only modules and adapter forwarding wrappers that add navigation
   hops or repeated host callback shapes.

## Inventory

| Machine                    | Representation                                                                                                                 | Risk        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| Board interaction          | Nullable `creating`, `moving`, `lasso`, `connecting`, `reconnecting`, `editing`, `settling`; projected by `boardInteraction()` | Medium      |
| Cloud sync                 | `ICloudStatus` union plus ~14 runtime refs, pending save, conflict/retry state                                                 | Medium-high |
| Agent run                  | `AgentRunStatus` union + SQL `CHECK` + guarded `running` transition                                                            | Low         |
| Agent activity / subagents | Typed status unions + SQL `CHECK` and legacy migration in [storage.ts](../packages/api/src/agent/storage.ts)                   | Low         |
| Comment threads            | `comment_threads.resolved_at` and message rows                                                                                 | Low         |
| Notifications              | `notifications.read_at`                                                                                                        | Low         |
| WebSocket presence         | Socket attachment `{ closed?, lastSeen }` plus TTL filtering                                                                   | Low-medium  |
| OAuth / auth session       | Signed cookie state plus D1 session rows                                                                                       | Low         |
| Board overlays / menus     | `ToolbarMenu` union; component-local booleans for other overlays                                                               | Low         |
| Export / image search      | Component-local status/error flags, busy/alive refs                                                                            | Low         |
| Touch interaction          | Per-board `ITouchState` created by `createTouchState()`                                                                        | Low         |

## Findings

### F1 — Fixed: a conflict could merge the wrong local snapshot

`flushSave` persisted the in-flight snapshot and could replace newer local edits
during conflict recovery.

Fix in [cloud/engine.ts](../packages/board/src/board/surface/cloud/engine.ts) and
[use-cloud-sync.tsx](../packages/board/src/board/surface/cloud/use-cloud-sync.tsx):

- persist `stateRef.current` on save failure;
- re-read the latest local state after loading the remote snapshot before
  merging;
- keep the in-flight snapshot only for successful-save bookkeeping.

### F2 — Fixed: abort/timeout status could be overwritten by a resumed run

Terminal run statuses are now protected by `finishRunRecord` in
[runs.ts](../packages/api/src/agent/runs.ts), which only transitions rows that
are still `running`, and by typed `AgentRunStatus` helpers in
[agent-run-state.ts](../packages/api/src/agent-run-state.ts). Abort and timeout
paths mark the run and activity explicitly.

### F3 — Fixed: module-level touch state leaked between board instances

`lastTap` and `panMode` were module-scoped. They now live in a per-board
`ITouchState` created in [touch-state.ts](../packages/board/src/board/engine/touch-state.ts)
and exposed through the board API, with a regression test verifying isolation
between two mounted instances.

### F4 — Fixed: agent activity and subagent statuses were unconstrained strings

Status values are now typed in [agent/status.ts](../packages/api/src/agent/status.ts)
and enforced by SQL `CHECK` constraints, including migrations that coerce
legacy invalid rows to `error`, in [agent/storage.ts](../packages/api/src/agent/storage.ts).
Host interfaces pass `AgentActivityStatus` instead of arbitrary strings.

### F5 — Partly fixed: board interaction projection and tool-switch cleanup

[interaction.ts](../packages/board/src/board/interaction.ts) projects the active
`IBoardInteraction` discriminated union and exposes it as `data-interaction`.
Tool switching in [shell-actions.ts](../packages/board/src/board/engine/shell-actions.ts)
now cancels active create/connect/reconnect drafts before changing tools, with
regression tests.

The backing `BoardState` can still represent illegal combinations because the
ui-sdk primitives own the `moving`, `settling`, `lasso`, and draft slots. A
future fix is to move to a single composed interaction slot when available.

### F6 — Fixed: menu state is one active union

The selection toolbar uses one `ToolbarMenu` value through
[toolbar-menu.ts](../packages/board/src/board/toolbar-menu.ts) instead of
several booleans. Re-clicking the active menu closes it.

### F7 — Mostly fixed: bounded slot contracts replace casts

[render/types.ts](../packages/board/src/board/render/types.ts) and
[flow/slot-types.ts](../packages/board/src/flow/slot-types.ts) still describe
primitive state/API shapes structurally, because deriving them directly from
the primitive definitions causes recursive type inference in ui-sdk.

The slot helpers now constrain their generic state/API parameters to those
contracts. Since the real primitive `SlotFactory` is passed into the helpers,
TypeScript checks that the actual primitives satisfy the contracts at the call
site, and callbacks receive the primitive state/API directly instead of
`as unknown as` casts. Drag draft fields are typed with the real `MoveDraft` /
`LassoDraft` types.

Remaining casts are limited to popup slot plumbing (whose state/API contracts
are not exported by ui-sdk) and opaque resize-handle string props.

### F8 — Fixed: cloud runtime state and pure transitions

[cloud/types.ts](../packages/board/src/board/surface/cloud/types.ts) exposes one
mutable `ICloudState` object instead of separate refs for revision, conflict,
retry, readiness, abort, and pending save fields.

State transitions live in [cloud/reducer.ts](../packages/board/src/board/surface/cloud/reducer.ts)
as a pure reducer (`reduceCloudState`) keyed by explicit actions. The engine
and presence layer apply those results through `applyCloudAction`, while the
engine keeps only effectful orchestration: network loads/saves, timers, abort
controllers, React setters, and local pending-save storage. Unit tests cover
the reducer directly as well as the async engine paths and TLA models.

### F9 — Partly fixed: shared host contracts; small facades retained

Intentional stable facades (`model.ts`, `comments.tsx`, `agent-panel.tsx`,
`connectors/menus.tsx`, package entrypoints) remain. Small type-only modules
(`share/types.ts`, `selection/selection-types.ts`, `agent/host-types.ts`) are
kept as lightweight shared contracts because they hold type-only definitions
without runtime coupling.

Repeated agent activity/event callback shapes are now defined once in
[host-types.ts](../packages/api/src/agent/host-types.ts) and reused by
[host-adapters.ts](../packages/api/src/agent/host-adapters.ts),
[turn-runtime.ts](../packages/api/src/agent/turn-runtime.ts),
[turn-ask.ts](../packages/api/src/agent/turn-ask.ts),
[recovery.ts](../packages/api/src/agent/recovery.ts),
[routes.ts](../packages/api/src/agent/routes.ts), and
[service.ts](../packages/api/src/agent/service.ts). `AgentService` builds
activity/event/finish host helpers once and spreads them into each host
adapter, reducing forwarding boilerplate and type drift.

## Quality gates

Local gates are `bun run lint`, `bun run format:check`, `bun run typecheck`,
`bun run test`, and `bun run build`. `bun run verify` runs all five.

CI is defined in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) and
runs the parallel `static`, `unit`, `coverage`, `build-app`, and `build-docs`
jobs on every push to `main` and every pull request. It uses Node 24 and Bun
1.5, with read-only repository permissions and no Cloudflare secrets.

Board coverage thresholds in [vitest.config.ts](../packages/board/vitest.config.ts)
are 96% statements, 86% branches, 97% functions, and 97% lines. Mutation testing
(`bun run --filter @uikit/board test:mutation`) covers the pure logic modules in
`stryker.config.json`.

## TLA-ts assessment

`tla-ts` remains useful for the cloud-sync and agent-run machines because both
fit in finite state and the important properties are local invariants. Keep the
models as design checks and run them manually; do not replace unit tests with
them.

```bash
bun run tla:cloud
bun run tla:agent
```

The current models live in [specs/cloud-sync.tla.ts](../specs/cloud-sync.tla.ts)
and [specs/agent-run.tla.ts](../specs/agent-run.tla.ts). The cloud model mirrors
the reducer/engine lifecycle fields (`pendingSave`, `saveInFlight`, `conflict`,
bounded recovery, and `disposed`), while the agent model covers terminal run
statuses after abort/timeout.
