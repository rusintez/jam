# State-machine models

These are reduced TLA-ts models for the two highest-risk asynchronous state
machines in Jam. They are design checks, not a substitute for the TypeScript
tests.

```bash
npx --yes tla specs/cloud-sync.tla.ts
npx --yes tla specs/agent-run.tla.ts
```

The models use finite state only. They do not model React rendering, Durable
Object storage, network failures inside individual calls, or the full agent
tool loop.

- [`cloud-sync.tla.ts`](cloud-sync.tla.ts) checks serialized saves, load-before-
  save, conflict stopping, and error-state work retention.
- [`agent-run.tla.ts`](agent-run.tla.ts) checks that abort and timeout terminal
  states cannot be overwritten by the resumed run path.

See [`../docs/state-machine-audit.md`](../docs/state-machine-audit.md) for the
audit findings and remaining follow-ups.
