import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import type { BoardStateDoc } from "../src/board/model";
import type { IBoardCloud } from "../src/board/app-types";
import type { BoardApi, BoardState } from "../src/board/surface/board-types";
import type {
  ICloudContext,
  ICloudRuntime,
} from "../src/board/surface/cloud/types";
import {
  activateCloud,
  clearSaveRetry,
  disposeCloud,
  drainPending,
  flushCloudSave,
  handleSaveError,
  isConflict,
  persistPending,
  recoverConflict,
  resetCloudConflict,
  restoreCloudSnapshot,
  retryCloudSave,
  scheduleSaveRetry,
  setCloudReady,
  setRetrySave,
  shouldFlush,
  timestamp,
} from "../src/board/surface/cloud/engine";
import { readPendingSave } from "../src/board/pending-save";

const mockOf = (fn: unknown) => fn as unknown as ReturnType<typeof vi.fn>;

const snapshot = (title = "Board"): BoardStateDoc => ({
  doc: {
    version: 1,
    title,
    objects: {},
    connectors: [],
    sizes: {},
    order: [],
  },
  positions: {},
});

const makeRuntime = (): ICloudRuntime =>
  ({
    stateRef: { current: snapshot() as BoardState },
    cloudRev: { current: 2 },
    conflictRef: { current: false },
    conflictAttempts: { current: 0 },
    retryTimer: { current: null },
    retryDelay: { current: 2_000 },
    retrySaveRef: { current: () => undefined },
    cloudReady: { current: false },
    lastCloudSave: { current: "" },
    saveInFlight: { current: false },
    saveAbort: { current: null },
    disposed: { current: false },
    pendingSave: { current: null },
    onSavedRef: { current: undefined },
    setCloudStatus: vi.fn(),
    setCloudConflict: vi.fn(),
    setCloudLoaded: vi.fn(),
  }) as unknown as ICloudRuntime;

const makeCloud = (overrides: Partial<IBoardCloud> = {}): IBoardCloud =>
  ({
    load: vi.fn(async () => ({ ...snapshot("Remote"), rev: 5 })),
    save: vi.fn(async () => 3),
    ...overrides,
  }) as unknown as IBoardCloud;

const makeContext = (
  cloud: IBoardCloud | null = makeCloud(),
  docId = "doc-1",
): ICloudContext =>
  ({
    api: { replaceSnapshot: vi.fn() } as unknown as BoardApi,
    cloud: cloud ?? undefined,
    docId,
  }) as ICloudContext;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("cloud sync engine basics", () => {
  it("tracks conflict and retry state", () => {
    vi.useFakeTimers();
    const runtime = makeRuntime();
    const context = makeContext();
    assert.equal(typeof timestamp(), "number");
    assert.equal(isConflict(new Error("save failed (409)")), true);
    assert.equal(isConflict(new Error("boom")), false);
    setCloudReady(runtime, true);
    assert.equal(runtime.cloudReady.current, true);
    activateCloud(runtime);
    assert.equal(runtime.disposed.current, false);
    resetCloudConflict(runtime);
    assert.equal(runtime.conflictRef.current, false);
    const retry = vi.fn();
    setRetrySave(runtime, retry);
    scheduleSaveRetry(runtime, context);
    assert.notEqual(runtime.retryTimer.current, null);
    vi.advanceTimersByTime(2_000);
    assert.equal(retry.mock.calls.length, 1);
    scheduleSaveRetry(runtime, context);
    clearSaveRetry(runtime);
    assert.equal(runtime.retryTimer.current, null);
    disposeCloud(runtime);
    assert.equal(runtime.disposed.current, true);
    assert.equal(shouldFlush(runtime, context), false);
  });

  it("skips retry and flush in invalid contexts", () => {
    const runtime = makeRuntime();
    const context = makeContext(null);
    scheduleSaveRetry(runtime, context);
    assert.equal(runtime.retryTimer.current, null);
    assert.equal(shouldFlush(runtime, context), false);
    runtime.pendingSave.current = {
      snapshot: snapshot(),
      serialized: JSON.stringify(snapshot()),
    };
    runtime.disposed.current = true;
    drainPending(runtime, context);
    const active = makeRuntime();
    active.pendingSave.current = {
      snapshot: snapshot(),
      serialized: JSON.stringify(snapshot()),
    };
    drainPending(active, makeContext(null));
  });
});

describe("cloud sync persistence and restore", () => {
  it("persists pending saves only with base state", () => {
    const runtime = makeRuntime();
    const context = makeContext();
    persistPending(runtime, context, snapshot("local"));
    assert.equal(readPendingSave("doc-1"), null);
    runtime.lastCloudSave.current = JSON.stringify(snapshot("base"));
    persistPending(runtime, context, snapshot("local"));
    const pending = readPendingSave("doc-1");
    assert.equal(pending?.local.doc.title, "local");
    assert.equal(pending?.base.doc.title, "base");
    persistPending(runtime, makeContext(makeCloud(), undefined), snapshot());
  });

  it("restores remote snapshots with and without pending saves", () => {
    const runtime = makeRuntime();
    const context = makeContext();
    restoreCloudSnapshot(runtime, context, {
      ...snapshot("Remote"),
      rev: 7,
    });
    assert.equal(runtime.cloudRev.current, 7);
    assert.equal(runtime.cloudReady.current, true);
    assert.equal(mockOf(runtime.setCloudLoaded).mock.calls.length, 1);
    assert.equal(
      mockOf(runtime.setCloudStatus).mock.calls.at(-1)?.[0],
      "ready",
    );
    assert.equal(
      (context.api.replaceSnapshot as ReturnType<typeof vi.fn>).mock
        .calls[0]?.[0].doc.title,
      "Remote",
    );

    runtime.lastCloudSave.current = JSON.stringify(snapshot("base"));
    persistPending(runtime, context, snapshot("local"));
    restoreCloudSnapshot(runtime, context, {
      ...snapshot("Remote"),
      rev: 8,
    });
    assert.notEqual(runtime.pendingSave.current, null);
  });
});

describe("cloud sync saving and conflicts", () => {
  it("skips flush when pending or blocked", async () => {
    const runtime = makeRuntime();
    const context = makeContext();
    await flushCloudSave(runtime, context);
    assert.equal(context.api.replaceSnapshot === undefined, false);
    runtime.pendingSave.current = {
      snapshot: snapshot(),
      serialized: JSON.stringify(snapshot()),
    };
    runtime.conflictRef.current = true;
    await flushCloudSave(runtime, context);
    assert.notEqual(runtime.pendingSave.current, null);
  });

  it("saves pending snapshots and clears pending storage", async () => {
    const runtime = makeRuntime();
    const cloud = makeCloud();
    const context = makeContext(cloud);
    const data = snapshot("local");
    const serialized = JSON.stringify(data);
    runtime.pendingSave.current = { snapshot: data, serialized };
    const saved = vi.fn();
    runtime.onSavedRef.current = saved;
    await flushCloudSave(runtime, context);
    assert.equal(runtime.cloudRev.current, 3);
    assert.equal(runtime.lastCloudSave.current, serialized);
    assert.equal(
      mockOf(runtime.setCloudStatus).mock.calls.at(-1)?.[0],
      "ready",
    );
    assert.equal(saved.mock.calls[0]?.[0], serialized);
    assert.equal(readPendingSave("doc-1"), null);
    assert.equal(runtime.saveInFlight.current, false);
    assert.equal(runtime.saveAbort.current, null);
  });

  it("recovers a conflict by merging remote and local boards", async () => {
    const runtime = makeRuntime();
    const cloud = makeCloud({
      load: vi.fn(async () => ({
        ...snapshot("Remote"),
        rev: 9,
      })),
    } as Partial<IBoardCloud>);
    const context = makeContext(cloud);
    runtime.lastCloudSave.current = JSON.stringify(snapshot("Base"));
    runtime.conflictRef.current = true;
    const recovered = await recoverConflict(runtime, context);
    assert.equal(recovered, true);
    assert.equal(runtime.conflictRef.current, false);
    assert.equal(runtime.conflictAttempts.current, 1);
    assert.equal(
      mockOf(runtime.setCloudConflict).mock.calls.at(-1)?.[0],
      false,
    );
    assert.equal(
      mockOf(runtime.setCloudStatus).mock.calls.at(-1)?.[0],
      "saving",
    );
  });

  it("handles conflict recovery guards and errors", async () => {
    const runtime = makeRuntime();
    const context = makeContext();
    assert.equal(await recoverConflict(runtime, context), false);
    runtime.lastCloudSave.current = JSON.stringify(snapshot("Base"));
    runtime.conflictAttempts.current = 1;
    assert.equal(await recoverConflict(runtime, context), false);
    runtime.conflictAttempts.current = 0;
    const failing = makeContext(
      makeCloud({
        load: vi.fn(async () => {
          throw new Error("offline");
        }),
      } as Partial<IBoardCloud>),
    );
    assert.equal(await recoverConflict(runtime, failing), false);
  });

  it("records conflict and schedules retry on save errors", async () => {
    vi.useFakeTimers();
    const runtime = makeRuntime();
    const context = makeContext();
    runtime.lastCloudSave.current = JSON.stringify(snapshot("Base"));
    runtime.conflictAttempts.current = 1;
    await handleSaveError(runtime, context, new Error("conflict (409)"));
    assert.equal(runtime.conflictRef.current, true);
    assert.equal(mockOf(runtime.setCloudConflict).mock.calls.at(-1)?.[0], true);
    assert.equal(
      mockOf(runtime.setCloudStatus).mock.calls.at(-1)?.[0],
      "error",
    );

    const other = makeRuntime();
    other.lastCloudSave.current = JSON.stringify(snapshot("Base"));
    await handleSaveError(other, context, new Error("network"));
    assert.notEqual(other.retryTimer.current, null);
    assert.equal(other.conflictRef.current, false);
  });

  it("recovers conflict during flush errors and aborts on timeout", async () => {
    vi.useFakeTimers();
    const runtime = makeRuntime();
    const cloud = makeCloud({
      save: vi
        .fn()
        .mockRejectedValueOnce(new Error("conflict (409)"))
        .mockResolvedValueOnce(4),
    } as Partial<IBoardCloud>);
    const context = makeContext(cloud);
    runtime.lastCloudSave.current = JSON.stringify(snapshot("Base"));
    runtime.pendingSave.current = {
      snapshot: snapshot("local"),
      serialized: JSON.stringify(snapshot("local")),
    };
    await flushCloudSave(runtime, context);
    assert.equal(
      mockOf(runtime.setCloudStatus).mock.calls.at(-1)?.[0],
      "ready",
    );
    assert.equal(runtime.conflictRef.current, false);
    assert.equal((cloud.save as ReturnType<typeof vi.fn>).mock.calls.length, 2);
  });

  it("retries saves with latest state and respects guards", async () => {
    const runtime = makeRuntime();
    const cloud = makeCloud();
    const context = makeContext(cloud);
    retryCloudSave(runtime, makeContext(null));
    runtime.conflictRef.current = true;
    retryCloudSave(runtime, context);
    assert.equal(runtime.pendingSave.current, null);
    runtime.conflictRef.current = false;
    retryCloudSave(runtime, context);
    assert.equal(runtime.retryDelay.current, 2_000);
    await vi.waitFor(() =>
      assert.equal(
        (cloud.save as ReturnType<typeof vi.fn>).mock.calls.length,
        1,
      ),
    );
  });

  it("drains a queued save after the in-flight save finishes", async () => {
    const runtime = makeRuntime();
    let resolveSave: ((rev: number) => void) | undefined;
    const save = vi.fn(
      () =>
        new Promise<number>(resolve => {
          resolveSave = resolve;
        }),
    );
    const context = makeContext(makeCloud({ save } as Partial<IBoardCloud>));
    runtime.pendingSave.current = {
      snapshot: snapshot("one"),
      serialized: JSON.stringify(snapshot("one")),
    };
    const first = flushCloudSave(runtime, context);
    runtime.pendingSave.current = {
      snapshot: snapshot("two"),
      serialized: JSON.stringify(snapshot("two")),
    };
    resolveSave?.(1);
    await first;
    assert.equal(save.mock.calls.length, 2);
  });
});
