import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  applyCloudAction,
  createCloudState,
  reduceCloudState,
} from "../src/board/surface/cloud/reducer";
import type {
  ICloudState,
  IPendingCloudSave,
} from "../src/board/surface/cloud/types";
import type { BoardStateDoc } from "../src/board/model";

const pending: IPendingCloudSave = {
  snapshot: {
    doc: {
      version: 1,
      title: "Board",
      objects: {},
      connectors: [],
      sizes: {},
      order: [],
    },
    positions: {},
  } as BoardStateDoc,
  serialized: "{}",
};

const abort = () => new AbortController();
const noopRetry = () => {};

describe("cloud reducer lifecycle and retry", () => {
  it("returns new state without mutating the input", () => {
    const state = createCloudState();
    assert.equal(state.lastCloudSave, "");
    const ready = reduceCloudState(state, { type: "set-ready", ready: true });
    assert.equal(state.ready, false);
    assert.equal(ready.ready, true);
    const withRetry = reduceCloudState(ready, {
      type: "set-retry-save",
      retrySave: noopRetry,
    });
    assert.equal(withRetry.retrySave, noopRetry);
  });

  it("handles activation, disposal, and conflict reset", () => {
    const active = reduceCloudState(createCloudState(), { type: "activate" });
    assert.equal(active.disposed, false);
    const disposed = reduceCloudState(active, { type: "dispose" });
    assert.equal(disposed.disposed, true);
    const conflicted = reduceCloudState(disposed, {
      type: "conflict-detected",
    });
    assert.equal(conflicted.conflict, true);
    assert.equal(
      reduceCloudState(conflicted, { type: "reset-conflict" }).conflict,
      false,
    );
  });

  it("schedules retry timers with capped exponential backoff", () => {
    const first = reduceCloudState(createCloudState(), {
      type: "retry-scheduled",
      timer: 1,
    });
    assert.equal(first.retryDelay, 4_000);
    first.retryDelay = 20_000;
    const capped = reduceCloudState(first, {
      type: "retry-scheduled",
      timer: 2,
    });
    assert.equal(capped.retryDelay, 30_000);
    assert.equal(
      reduceCloudState(capped, { type: "retry-cleared" }).retryTimer,
      null,
    );
    assert.equal(
      reduceCloudState(capped, { type: "queue-save", pending }).pendingSave,
      pending,
    );
  });
});

describe("cloud reducer save lifecycle", () => {
  it("tracks start, success, and matching abort cleanup", () => {
    const controller = abort();
    const queued = reduceCloudState(createCloudState(), {
      type: "queue-save",
      pending,
    });
    const started = reduceCloudState(queued, {
      type: "save-started",
      abort: controller,
    });
    assert.equal(started.pendingSave, null);
    assert.equal(started.saveInFlight, true);
    assert.equal(started.saveAbort, controller);
    const succeeded = reduceCloudState(started, {
      type: "save-succeeded",
      rev: 4,
      serialized: "saved",
    });
    assert.equal(succeeded.cloudRev, 4);
    assert.equal(succeeded.retryDelay, 2_000);
    assert.equal(succeeded.lastCloudSave, "saved");
    const settled = reduceCloudState(succeeded, {
      type: "save-settled",
      abort: controller,
    });
    assert.equal(settled.saveInFlight, false);
    assert.equal(settled.saveAbort, null);
  });

  it("keeps a newer abort controller when an older save settles", () => {
    const older = abort();
    const newer = abort();
    const started = reduceCloudState(createCloudState(), {
      type: "save-started",
      abort: newer,
    });
    const settled = reduceCloudState(started, {
      type: "save-settled",
      abort: older,
    });
    assert.equal(settled.saveAbort, newer);
  });

  it("queues retries and resets retry delay", () => {
    const base = { ...createCloudState(), retryDelay: 30_000 };
    const next = reduceCloudState(base, { type: "retry-queued", pending });
    assert.equal(next.retryDelay, 2_000);
    assert.equal(next.pendingSave, pending);
  });
});

describe("cloud reducer conflict and restore", () => {
  it("recovers conflicts and restores snapshots", () => {
    const attempted = reduceCloudState(createCloudState(), {
      type: "conflict-attempt",
    });
    assert.equal(attempted.conflictAttempts, 1);
    const recovered = reduceCloudState(attempted, {
      type: "conflict-recovered",
      rev: 8,
      lastCloudSave: "remote",
      pending,
    });
    assert.equal(recovered.conflict, false);
    assert.equal(recovered.cloudRev, 8);
    assert.equal(recovered.pendingSave, pending);
    const restored = reduceCloudState(recovered, {
      type: "snapshot-restored",
      rev: 9,
      lastCloudSave: "snapshot",
      pendingSave: null,
    });
    assert.equal(restored.ready, true);
    assert.equal(restored.conflict, false);
    assert.equal(restored.conflictAttempts, 0);
    assert.equal(restored.pendingSave, null);
    assert.equal(restored.lastCloudSave, "snapshot");
  });

  it("applies remote snapshots and preserves rev when omitted", () => {
    const initial: ICloudState = { ...createCloudState(), cloudRev: 3 };
    const updated = reduceCloudState(initial, {
      type: "remote-snapshot",
      rev: 5,
      serialized: "remote",
    });
    assert.equal(updated.cloudRev, 5);
    assert.equal(updated.lastCloudSave, "remote");
    const unchanged = reduceCloudState(updated, {
      type: "remote-snapshot",
      serialized: "next",
    });
    assert.equal(unchanged.cloudRev, 5);
    assert.equal(unchanged.lastCloudSave, "next");
  });

  it("mutates the stable state object in place through the adapter", () => {
    const state = createCloudState();
    applyCloudAction(state, { type: "set-ready", ready: true });
    assert.equal(state.ready, true);
  });
});
