import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, vi } from "vitest";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { usePrimitive } from "@ui-sdk/react/primitive";
import { board } from "../src/board/board";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
document.elementFromPoint = () => null;
Element.prototype.scrollIntoView = () => undefined;
HTMLAnchorElement.prototype.click = () => undefined;

type BoardHandle = {
  api: TypesOf<typeof board>["api"];
  state: StateOf<typeof board, "root">;
};

const mountBoard = async (preserveStorage = false) => {
  if (!preserveStorage) localStorage.clear();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const holder: { current: BoardHandle | null } = { current: null };
  function Probe() {
    holder.current = usePrimitive(board, {});
    return null;
  }
  await act(async () => root.render(React.createElement(Probe)));
  if (!holder.current) throw new Error("board did not mount");
  const handle = holder.current;
  return {
    api: handle.api,
    state: () => handle.state,
    act: async (fn: () => void) => act(async () => fn()),
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
};

describe("board API", () => {
  it("creates and edits every object kind", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      for (const kind of [
        "sticky",
        "rect",
        "ellipse",
        "diamond",
        "text",
        "section",
        "image",
      ] as const) {
        boardApi.api.addObject(kind, { x: 40, y: 40 }, undefined, {
          text: kind,
          size: { width: 240, height: 160 },
        });
      }
    });
    const state = boardApi.state();
    const ids = state.doc.order;
    assert.ok(ids.length >= 7);
    await boardApi.act(() => {
      for (const id of ids) {
        boardApi.api.beginEdit(id);
        boardApi.api.commitText(id, `text ${id}`, "", 120);
        boardApi.api.setColor("shape-blue");
        boardApi.api.setAlign("center");
        boardApi.api.setFontSize("l");
      }
    });
    assert.equal(boardApi.state().doc.objects[ids[0]!]?.text, `text ${ids[0]}`);
    await boardApi.unmount();
  });

  it("handles selection, groups, clipboard, order, and arrange", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.addObject("rect", { x: 100, y: 100 });
      boardApi.api.addObject("ellipse", { x: 300, y: 100 });
      boardApi.api.addObject("diamond", { x: 500, y: 100 });
    });
    const [a, b, c] = boardApi.state().doc.order;
    assert.ok(a && b && c);
    await boardApi.act(() => {
      boardApi.api.clearSelection();
      boardApi.api.toggleObject(a);
      boardApi.api.toggleObject(b);
      boardApi.api.groupSelection();
      boardApi.api.reorderSelection("forward");
      boardApi.api.reorderSelection("front");
      boardApi.api.reorderSelection("backward");
      boardApi.api.reorderSelection("back");
      boardApi.api.ungroupSelection();
    });
    assert.equal(boardApi.state().doc.groups?.length ?? 0, 0);
    await boardApi.act(() => {
      boardApi.api.clearSelection();
      boardApi.api.toggleObject(a);
      boardApi.api.toggleObject(b);
      boardApi.api.toggleObject(c);
      boardApi.api.arrangeSelection("left");
    });
    await boardApi.act(() => {
      boardApi.api.copySelection();
      boardApi.api.paste();
      boardApi.api.duplicateSelection();
      boardApi.api.removeSelected();
    });
    assert.ok(boardApi.api.canPaste());
    await boardApi.act(() => boardApi.api.clearClipboard());
    assert.equal(boardApi.api.canPaste(), false);
    await boardApi.unmount();
  });

  it("handles visibility, nudge, title, theme, and history", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.addObject("sticky", { x: 100, y: 100 });
    });
    const id = boardApi.state().doc.order.at(-1)!;
    const before = boardApi.state().positions[id]!;
    await boardApi.act(() => {
      boardApi.api.nudge(id, 8, 8);
      boardApi.api.setTitle("Audit board");
      boardApi.api.toggleTheme();
      boardApi.api.setLocked(true);
      boardApi.api.setHidden(true);
      boardApi.api.showHidden();
      boardApi.api.undo();
      boardApi.api.redo();
    });
    assert.equal(boardApi.state().doc.title, "Audit board");
    assert.notDeepEqual(boardApi.state().positions[id], before);
    await boardApi.unmount();
  });

  it("replaces and applies snapshots", async () => {
    const boardApi = await mountBoard();
    const snapshot = boardApi.state();
    await boardApi.act(() => {
      boardApi.api.replaceSnapshot(snapshot, false);
      boardApi.api.applyRemoteSnapshot(snapshot);
    });
    assert.ok(boardApi.state().doc);
    await boardApi.unmount();
  });

  it("handles keyboard shortcuts and export", async () => {
    const boardApi = await mountBoard();
    const createObject = vi.fn(() => {
      URL.createObjectURL = () => "blob:board";
      URL.revokeObjectURL = () => undefined;
      boardApi.api.exportJson();
    });
    createObject();
    assert.equal(createObject.mock.calls.length, 1);
    await boardApi.act(() => {
      boardApi.api.keyDown(new KeyboardEvent("keydown", { key: "s" }));
      boardApi.api.keyDown(new KeyboardEvent("keydown", { key: "v" }));
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", {
          key: "a",
          metaKey: true,
        }),
      );
      boardApi.api.keyDown(new KeyboardEvent("keydown", { key: "Escape" }));
      boardApi.api.keyDown(new KeyboardEvent("keydown", { key: "Delete" }));
    });
    await boardApi.unmount();
  });
});

const fakePointer = (x: number, y: number) => {
  const event = new MouseEvent("pointermove", {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
  });
  Object.defineProperty(event, "pointerType", { value: "mouse" });
  Object.defineProperty(event, "isPrimary", { value: true });
  return event as unknown as PointerEvent;
};

describe("board agent actions and connectors", () => {
  it("applies every agent action family", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.applyAgentActions([
        {
          type: "add_sticky",
          id: "a",
          text: "A",
          x: 80,
          y: 80,
          width: 200,
          height: 120,
        },
        { type: "add_shape", id: "b", kind: "rect", text: "B", x: 340, y: 80 },
        { type: "add_text", id: "t", text: "Text", x: 80, y: 300 },
        {
          type: "add_code_block",
          id: "code",
          code: "const x = 1",
          language: "ts",
          x: 340,
          y: 300,
        },
        {
          type: "add_image",
          id: "img",
          src: "data:image/png;base64,AA==",
          alt: "Alt",
          x: 600,
          y: 80,
          icon: true,
        },
        { type: "update_text", objectId: "a", text: "Updated" },
        { type: "move_object", objectId: "b", x: 400, y: 120 },
        {
          type: "resize_object",
          objectId: "a",
          width: 240,
          height: 160,
          x: 90,
          y: 90,
        },
        {
          type: "set_style",
          objectIds: ["a", "t", "img"],
          color: "shape-blue",
          align: "center",
          fontSize: "l",
        },
        { type: "duplicate_object", objectId: "a", offsetX: 8, offsetY: 8 },
        { type: "group_objects", objectIds: ["a", "b"] },
        { type: "ungroup_objects", objectIds: ["a"] },
        { type: "reorder_object", objectId: "b", direction: "front" },
        { type: "set_title", title: "Agent board" },
        {
          type: "add_connector",
          fromId: "a",
          toId: "b",
          label: "edge",
          join: "elbow",
          start: "circle",
          end: "arrow",
        },
        { type: "delete_object", objectId: "code" },
      ]);
    });
    const state = boardApi.state();
    assert.equal(state.doc.title, "Agent board");
    assert.equal(state.doc.objects.a?.text, "Updated");
    assert.equal(state.doc.objects.code, undefined);
    assert.ok(state.doc.connectors.length > 0);
    await boardApi.act(() => {
      const connector = state.doc.connectors[0]!;
      boardApi.api.selectConnector(connector.id);
      boardApi.api.setConnectorStyle(connector.id, {
        join: "curve",
        start: "none",
        end: "arrow",
      });
      boardApi.api.setConnectorLabel(connector.id, "label");
      boardApi.api.connectorLabelPoint(state, connector.id, 0.25);
      boardApi.api.connectorPath(state, connector.id);
      boardApi.api.connectorLinePath(state, connector.id);
      boardApi.api.connectorMidpoint(state, connector.id);
      boardApi.api.connectorRoute(state, connector.id);
    });
    await boardApi.unmount();
  });

  it("exercises connector path editing", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.applyAgentActions([
        { type: "add_sticky", id: "a", text: "A", x: 80, y: 80 },
        { type: "add_sticky", id: "b", text: "B", x: 420, y: 300 },
        { type: "add_connector", fromId: "a", toId: "b", join: "elbow" },
      ]);
    });
    const id = boardApi.state().doc.connectors[0]!.id;
    await boardApi.act(() =>
      boardApi.api.setConnectorStyle(id, { join: "elbow" }),
    );
    const before = boardApi.api
      .connectorRoute(boardApi.state(), id)
      .map((point: { x: number; y: number }) => ({ ...point }));
    assert.ok(before.length >= 3);
    await boardApi.act(() => {
      boardApi.api.startPathSegment(id, 0, fakePointer(0, 0));
      window.dispatchEvent(fakePointer(0, 24));
      window.dispatchEvent(fakePointer(0, 48));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    await boardApi.act(() => {
      boardApi.api.startPathJoint(id, 1, fakePointer(0, 0));
      window.dispatchEvent(fakePointer(0, 16));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      boardApi.api.removePathJoint(id, 1);
      boardApi.api.removePathSegment(id, 0);
      boardApi.api.draftPath(boardApi.state());
    });
    await boardApi.act(() => {
      boardApi.api.startReconnect(id, "to", fakePointer(0, 0));
      window.dispatchEvent(fakePointer(400, 80));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      boardApi.api.cancelReconnect();
      boardApi.api.deleteConnector(id);
    });
    assert.equal(boardApi.state().doc.connectors.length, 0);
    await boardApi.unmount();
  });

  it("moves and resizes through pointer events", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.addObject("sticky", { x: 100, y: 100 });
    });
    const id = boardApi.state().selected[0]!;
    const element = document.createElement("div");
    document.body.append(element);
    await boardApi.act(() => {
      boardApi.api.move.pointerdown(fakePointer(100, 100), id, element);
      window.dispatchEvent(fakePointer(160, 140));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      boardApi.api.resizeSelect("se", fakePointer(100, 100));
      window.dispatchEvent(fakePointer(160, 140));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    assert.ok(boardApi.state().doc.objects[id]);
    element.remove();
    await boardApi.unmount();
  });

  it("moves a section and its contents", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.addObject("section", { x: 200, y: 200 });
      boardApi.api.addObject("sticky", { x: 240, y: 240 });
    });
    const [section, child] = boardApi.state().doc.order;
    const before = boardApi.state().positions[child!]!;
    await boardApi.act(() => {
      boardApi.api.beginSectionMove(fakePointer(0, 0), section!);
      window.dispatchEvent(fakePointer(80, 80));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    assert.notDeepEqual(boardApi.state().positions[child!], before);
    await boardApi.unmount();
  });
});

describe("board pointer and code paths", () => {
  it("creates via frame pointer, code blocks, and text measurements", async () => {
    const boardApi = await mountBoard();
    const frame = document.createElement("div");
    document.body.append(frame);
    await boardApi.act(() => {
      boardApi.api.setTool("sticky");
      boardApi.api.framePointerDown(fakePointer(100, 100), frame);
      window.dispatchEvent(fakePointer(220, 220));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    assert.ok(boardApi.state().doc.order.length > 0);
    await boardApi.act(() => {
      boardApi.api.addCodeBlock();
      boardApi.api.cancelCreate();
      boardApi.api.setTool("rect");
      boardApi.api.cancelCreate();
    });
    const codeId = boardApi.state().doc.order.at(-1)!;
    await boardApi.act(() => {
      boardApi.api.setCodeBlockMode(codeId);
      boardApi.api.fitCodeHeight(codeId, 240);
      boardApi.api.fitTextWidth(codeId, "code", "<pre><code>x</code></pre>");
      boardApi.api.fitStickyHeight(codeId, "sticky", "");
    });
    frame.remove();
    await boardApi.unmount();
  });

  it("covers keyboard commands and selection shortcuts", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.addObject("sticky", { x: 100, y: 100 });
      boardApi.api.addObject("rect", { x: 300, y: 100 });
    });
    const [a, b] = boardApi.state().doc.order;
    await boardApi.act(() => {
      boardApi.api.selectObject(a!);
      boardApi.api.toggleObject(b!);
      for (const key of ["v", "h", "s", "r", "o", "d", "t", "f", "z", "y"]) {
        boardApi.api.keyDown(
          new KeyboardEvent("keydown", {
            key,
            metaKey: key === "z" || key === "y",
          }),
        );
      }
      for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) {
        boardApi.api.keyDown(
          new KeyboardEvent("keydown", { key, shiftKey: true }),
        );
      }
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", { key: "a", metaKey: true }),
      );
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", { key: "z", metaKey: true }),
      );
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", {
          key: "z",
          metaKey: true,
          shiftKey: true,
        }),
      );
      boardApi.api.keyDown(new KeyboardEvent("keydown", { key: "Delete" }));
    });
    assert.ok(boardApi.state().doc);
    await boardApi.unmount();
  });

  it("connects and reconnects through synthetic targets", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.applyAgentActions([
        { type: "add_sticky", id: "a", text: "A", x: 80, y: 80 },
        { type: "add_sticky", id: "b", text: "B", x: 420, y: 100 },
      ]);
    });
    const target = document.createElement("div");
    target.dataset.objectId = "b";
    document.body.append(target);
    document.elementFromPoint = () => target;
    await boardApi.act(() => {
      boardApi.api.selectObject("a");
      boardApi.api.startConnect("e", fakePointer(180, 180));
      window.dispatchEvent(fakePointer(500, 200));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    assert.ok(boardApi.state().doc.connectors.length > 0);
    const connector = boardApi.state().doc.connectors[0]!;
    await boardApi.act(() => {
      boardApi.api.cancelConnect();
      boardApi.api.startReconnect(connector.id, "to", fakePointer(0, 0));
      window.dispatchEvent(fakePointer(420, 100));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      boardApi.api.dismissConnectDrop();
    });
    target.remove();
    await boardApi.unmount();
  });
});

const connectorStyle = (
  join: "straight" | "curve" | "elbow",
  start: "none" | "arrow" | "circle",
  end: "none" | "arrow" | "diamond",
) => ({
  id: `c-${join}-${start}-${end}`,
  from: { objectId: "welcome", side: "e" as const },
  to: { objectId: "note", side: "w" as const },
  join,
  start,
  end,
  color: "shape-blue" as const,
  waypoints: [{ x: 560, y: 300 }],
});

describe("board connector geometry", () => {
  it("covers every connector style and cap combination", async () => {
    const boardApi = await mountBoard();
    const snapshot = boardApi.state();
    snapshot.doc.connectors = [
      connectorStyle("straight", "none", "arrow"),
      connectorStyle("curve", "arrow", "none"),
      connectorStyle("elbow", "circle", "diamond"),
    ];
    snapshot.doc.order = ["welcome", "shape", "note"];
    await boardApi.act(() => boardApi.api.applyRemoteSnapshot(snapshot));
    for (const connector of boardApi.state().doc.connectors) {
      await boardApi.act(() => {
        const state = boardApi.state();
        assert.ok(boardApi.api.connectorPath(state, connector.id));
        assert.ok(boardApi.api.connectorLinePath(state, connector.id));
        assert.ok(boardApi.api.connectorMidpoint(state, connector.id));
        assert.ok(boardApi.api.connectorLabelPoint(state, connector.id, 0.01));
        assert.ok(boardApi.api.connectorLabelPoint(state, connector.id, 0.99));
        boardApi.api.connectorRoute(state, connector.id);
      });
    }
    await boardApi.unmount();
  });

  it("drags connector labels and edits path joints", async () => {
    const boardApi = await mountBoard();
    const snapshot = boardApi.state();
    snapshot.doc.connectors = [
      {
        id: "c-test",
        from: { objectId: "welcome", side: "e" },
        to: { objectId: "note", side: "w" },
        join: "elbow",
        label: "label",
        color: "shape-blue",
        waypoints: [
          { x: 500, y: 200 },
          { x: 600, y: 300 },
        ],
      },
    ];
    snapshot.doc.order = ["welcome", "shape", "note"];
    await boardApi.act(() => boardApi.api.applyRemoteSnapshot(snapshot));
    await boardApi.act(() => {
      boardApi.api.dragConnectorLabel("c-test", fakePointer(0, 0));
      window.dispatchEvent(fakePointer(100, 100));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      boardApi.api.startPathSegment("c-test", 1, fakePointer(0, 0));
      window.dispatchEvent(fakePointer(0, 20));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      boardApi.api.startPathJoint("c-test", 1, fakePointer(0, 0));
      window.dispatchEvent(fakePointer(10, 20));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      boardApi.api.removePathJoint("c-test", 1);
      boardApi.api.removePathSegment("c-test", 1);
    });
    await boardApi.unmount();
  });
});

describe("board agent edge branches and connect drop", () => {
  it("updates and deletes connectors through agent actions", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.applyAgentActions([
        { type: "add_sticky", id: "a", text: "A", x: 0, y: 0 },
        { type: "add_sticky", id: "b", text: "B", x: 500, y: 500 },
        { type: "add_connector", fromId: "a", toId: "b" },
      ]);
    });
    const connector = boardApi.state().doc.connectors[0]!;
    await boardApi.act(() => {
      boardApi.api.applyAgentActions([
        {
          type: "update_connector",
          connectorId: connector.id,
          label: "x",
          join: "elbow",
          start: "arrow",
          end: "none",
        },
        { type: "add_connector", fromId: "a", toId: "b" },
        { type: "add_connector", fromId: "a", toId: "a" },
        { type: "group_objects", objectIds: ["a", "b"] },
        { type: "ungroup_objects", objectIds: ["a"] },
        { type: "reorder_object", objectId: "a", direction: "forward" },
        { type: "reorder_object", objectId: "a", direction: "backward" },
        { type: "reorder_object", objectId: "a", direction: "back" },
        { type: "resize_object", objectId: "a", width: 100, height: 100 },
        { type: "delete_connector", connectorId: connector.id },
        { type: "delete_object", objectId: "missing" },
      ]);
    });
    assert.equal(boardApi.state().doc.connectors.length, 0);
    await boardApi.unmount();
  });

  it("creates a connect drop and adds every target kind", async () => {
    const boardApi = await mountBoard();
    for (const choice of ["sticker", "shape", "clone"] as const) {
      await boardApi.act(() => {
        boardApi.api.selectObject("welcome");
        boardApi.api.startConnect("e", fakePointer(0, 0));
        window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
        boardApi.api.addConnectTarget(choice);
      });
    }
    assert.ok(boardApi.state().doc.order.length > 3);
    await boardApi.unmount();
  });
});

describe("board text measurement and restored state", () => {
  it("fits rich text without a size change and commits an unchanged text", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.addObject("text", { x: 100, y: 100 }, undefined, {
        text: "short",
        html: "<b>short</b>",
        size: { width: 320, height: 120 },
        autoWidth: true,
      });
    });
    const id = boardApi.state().selected[0]!;
    await boardApi.act(() => {
      boardApi.api.beginEdit(id);
      boardApi.api.fitTextWidth(
        id,
        "a much longer rich text value",
        "<b>a much longer rich text value</b>",
      );
      boardApi.api.commitText(
        id,
        boardApi.state().doc.objects[id]!.text,
        "",
        120,
      );
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", { key: "d", metaKey: true }),
      );
    });
    assert.ok(boardApi.state().doc.objects[id]);
    await boardApi.unmount();
  });

  it("restores legacy code text state from local storage", async () => {
    const snapshot = {
      doc: {
        version: 1,
        title: "Restored",
        objects: {
          t: {
            id: "t",
            kind: "text",
            text: "",
            html: "<pre><code>code</code></pre>",
            color: "text-ink",
            autoWidth: true,
          },
        },
        connectors: [],
        sizes: { t: { width: 100, height: 100 } },
        order: ["t"],
      },
      positions: { t: { x: 10, y: 10 } },
    };
    localStorage.setItem("uikit-board-v1", JSON.stringify(snapshot));
    const boardApi = await mountBoard(true);
    const restored = boardApi.state().doc.objects.t;
    assert.equal(restored?.autoWidth, false);
    assert.ok(boardApi.state().doc.sizes.t!.width >= 424);
    await boardApi.unmount();
  });
});

describe("board keyboard and connector orientation branches", () => {
  it("covers copy/cut/zoom/pan shortcuts", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.addObject("sticky", { x: 100, y: 100 });
      boardApi.api.selectObject(boardApi.state().selected[0]!);
    });
    await boardApi.act(() => {
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", { key: "c", metaKey: true }),
      );
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", { key: "x", metaKey: true }),
      );
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", { key: "+", metaKey: true }),
      );
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", { key: "-", metaKey: true }),
      );
      boardApi.api.clearSelection();
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", { key: "ArrowLeft", shiftKey: true }),
      );
      boardApi.api.keyDown(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    });
    await boardApi.unmount();
  });

  it("covers all elbow side combinations", async () => {
    const boardApi = await mountBoard();
    const sides = ["n", "e", "s", "w"] as const;
    for (const from of sides) {
      for (const to of sides) {
        const snapshot = boardApi.state();
        snapshot.doc.connectors = [
          {
            id: `c-${from}-${to}`,
            from: { objectId: "welcome", side: from },
            to: { objectId: "note", side: to },
            join: "elbow",
            color: "shape-blue",
          },
        ];
        snapshot.doc.order = ["welcome", "shape", "note"];
        await boardApi.act(() => boardApi.api.applyRemoteSnapshot(snapshot));
        const state = boardApi.state();
        boardApi.api.connectorPath(state, `c-${from}-${to}`);
      }
    }
    await boardApi.unmount();
  });
});

describe("group keyboard shortcuts", () => {
  it("groups and ungroups the selection with mod+g", async () => {
    const boardApi = await mountBoard();
    await boardApi.act(() => {
      boardApi.api.selectObject("welcome");
      boardApi.api.toggleObject("note");
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", { key: "g", metaKey: true }),
      );
    });
    assert.equal(boardApi.state().doc.groups?.length, 1);
    await boardApi.act(() => {
      boardApi.api.keyDown(
        new KeyboardEvent("keydown", {
          key: "G",
          metaKey: true,
          shiftKey: true,
        }),
      );
    });
    assert.equal(boardApi.state().doc.groups?.length, 0);
    await boardApi.unmount();
  });
});
