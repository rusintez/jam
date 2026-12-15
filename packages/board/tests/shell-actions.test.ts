import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import { createShellActions } from "../src/board/engine/shell-actions";
import type { BoardDoc } from "../src/board/model";

const doc: BoardDoc = {
  version: 1,
  title: "Board",
  objects: {},
  connectors: [],
  sizes: {},
  order: [],
};

const makeHost = (overrides: Record<string, unknown> = {}) => ({
  getState: () => ({
    doc,
    positions: {},
    needsFit: false,
    tool: "select" as const,
    selected: ["a"],
    selectedConnector: "c-1",
    editing: "a",
    creating: { kind: "sticky" },
    connecting: { targetId: null },
    reconnecting: { id: "c-1", end: "from" as const },
    ...overrides,
  }),
  setValue: vi.fn(),
  cancelCreate: vi.fn(),
  cancelConnect: vi.fn(),
  cancelReconnect: vi.fn(),
  undo: vi.fn(),
  redo: vi.fn(),
  duplicateSelection: vi.fn(),
  groupSelection: vi.fn(),
  ungroupSelection: vi.fn(),
  copySelection: vi.fn(() => true),
  removeSelected: vi.fn(),
  deleteConnector: vi.fn(),
  clearSelection: vi.fn(),
  viewport: { zoomBy: vi.fn(), zoomTo: vi.fn(), panBy: vi.fn() },
  fitAll: vi.fn(),
});

describe("shell tool switching", () => {
  it("cancels active create/connect drafts and clears selection", () => {
    const host = makeHost();
    createShellActions(host).setTool("sticky");
    assert.equal(host.cancelCreate.mock.calls.length, 1);
    assert.equal(host.cancelConnect.mock.calls.length, 1);
    assert.equal(host.cancelReconnect.mock.calls.length, 1);
    assert.deepEqual(
      host.setValue.mock.calls.map(call => call.slice(0, 2)),
      [
        ["selected", []],
        ["selectedConnector", null],
        ["editing", null],
        ["tool", "sticky"],
      ],
    );
  });

  it("cancels active drafts even when selecting the select tool", () => {
    const host = makeHost({
      selected: [],
      selectedConnector: null,
      editing: null,
    });
    createShellActions(host).setTool("select");
    assert.equal(host.cancelCreate.mock.calls.length, 1);
    assert.equal(host.cancelConnect.mock.calls.length, 1);
    assert.equal(host.cancelReconnect.mock.calls.length, 1);
    assert.deepEqual(host.setValue.mock.calls, [["tool", "select", "tool"]]);
  });

  it("does not cancel idle drafts when switching tools", () => {
    const host = makeHost({
      creating: null,
      connecting: null,
      reconnecting: null,
      editing: null,
      selected: [],
      selectedConnector: null,
    });
    createShellActions(host).setTool("hand");
    assert.equal(host.cancelCreate.mock.calls.length, 0);
    assert.equal(host.cancelConnect.mock.calls.length, 0);
    assert.equal(host.cancelReconnect.mock.calls.length, 0);
    assert.deepEqual(host.setValue.mock.calls, [["tool", "hand", "tool"]]);
  });
});
