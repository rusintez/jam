## Summary

<!-- What changed and why? Link the Linear issue and preview URL. -->

- Linear:
- Preview URL:
- Seeded state (dev-login workspace, expected starting state):

## Preview fixtures

- [ ] Preview seeded with minimal synthetic fixtures for the changed flow (user-visible changes)
- [ ] Seed state documented above with what to try
- [ ] Preview restored to the documented starting state after verification
- [ ] Preview deployed from the current head; no production data or secrets used

## Verification

- [ ] PR rebased on latest `main` and mergeable
- [ ] `bun run verify` (or targeted package checks documented below)
- [ ] Relevant browser/API/smoke verification run against the seeded preview
- [ ] PR Artifact published (`gh-pr-artifact`, Artifacts tab) and associated with the current head commit

### Evidence

<!--
User-visible changes: attach before/after screenshots or a short screen recording
to the `verification-report` / `ui-walkthrough` PR artifact. Backend/API/CLI/docs-only
changes: attach test/smoke results. Do not commit binaries to the repo.
-->

- Artifact:
- Commands/results:

## Review

- [ ] Maintainer (Vladimir or Jonah) reviewed the diff, tests, artifacts and preview
- [ ] Explicit approval given in the PR or thread before merge

## Docs, changelog and rollout

- [ ] Docs updated (`packages/docs/src/pages` and/or `docs/shell/*.md`) or not applicable
- [ ] `docs/shell/plan.md` status/decision log updated when architecture or workflow changed
- Risk / rollback:
