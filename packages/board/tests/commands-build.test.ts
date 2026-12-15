import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createSeed, type BoardDoc } from "../src/board/model";
import { buildCommands } from "../src/board/menus/commands/build";
import type { BoardApi, BoardState } from "../src/board/menus/commands/types";

const calls: string[] = [];

const apiProxy = (path: string[] = []): unknown =>
  new Proxy(function () {}, {
    get(_target, prop) {
      if (prop === "then") return undefined;
      if (typeof prop === "symbol") return undefined;
      return apiProxy([...path, String(prop)]);
    },
    apply() {
      calls.push(path.join("."));
      return apiProxy(path);
    },
  });

const api = apiProxy() as BoardApi;

const stateFor = (
  doc: BoardDoc,
  overrides: Partial<BoardState> = {},
): BoardState =>
  ({
    doc,
    positions: createSeed().positions,
    selected: [],
    selectedConnector: null,
    theme: "light",
    ...overrides,
  }) as BoardState;

const connector = {
  id: "c1",
  from: { objectId: "welcome", side: "e" },
  to: { objectId: "shape", side: "w" },
} as BoardDoc["connectors"][number];

const runAll = (
  state: BoardState,
  search: { images: number; icons: number },
) => {
  const commands = buildCommands(
    state,
    api,
    () => {
      search.images += 1;
    },
    () => {
      search.icons += 1;
    },
  );
  for (const command of commands) command.run();
  return commands;
};

describe("command building", () => {
  it("builds and runs the full command set", () => {
    calls.length = 0;
    const search = { images: 0, icons: 0 };
    const commands = runAll(stateFor(createSeed().doc), search);
    const ids = new Set(commands.map(command => command.id));
    for (const id of [
      "tool-select",
      "insert-sticky",
      "insert-image",
      "insert-icon",
      "arrange-align-left",
      "arrange-forward",
      "group",
      "undo",
      "zoom-in",
      "theme",
      "export",
      "align-left",
    ]) {
      assert.ok(ids.has(id), `missing ${id}`);
    }
    assert.ok(search.images > 0);
    assert.ok(search.icons > 0);
    assert.ok(calls.includes("setTool"));
    assert.ok(calls.includes("viewport.zoomBy"));
  });

  it("adds object color commands for each palette", () => {
    const seed = createSeed();
    for (const selected of [["welcome"], ["shape"], ["note"]]) {
      const commands = runAll(stateFor(seed.doc, { selected }), {
        images: 0,
        icons: 0,
      });
      assert.ok(commands.some(command => command.id.includes("color")));
    }
    const multi = runAll(
      stateFor(seed.doc, { selected: ["welcome", "shape", "note"] }),
      { images: 0, icons: 0 },
    );
    assert.ok(multi.length > 0);
  });

  it("adds edit-selected and connector commands when active", () => {
    const seed = createSeed();
    const doc: BoardDoc = { ...seed.doc, connectors: [connector] };
    const objectCommands = runAll(stateFor(doc, { selected: ["welcome"] }), {
      images: 0,
      icons: 0,
    });
    assert.ok(objectCommands.some(command => command.id === "edit-selected"));
    const connectorCommands = runAll(
      stateFor(doc, { selectedConnector: "c1" }),
      { images: 0, icons: 0 },
    );
    assert.ok(
      connectorCommands.some(command => command.id === "connector-straight"),
    );
    assert.ok(
      connectorCommands.some(command => command.id === "connector-delete"),
    );
  });
});
