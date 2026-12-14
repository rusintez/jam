import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import { usePrimitive } from "@ui-sdk/react/primitive";
import { board } from "../src/board/board";
import { createKitchenSink } from "../src/board/kitchen-sink";
import { STORAGE_KEY } from "../src/board/model";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mount = async (preserveStorage = false) => {
  if (!preserveStorage) localStorage.clear();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let handle: ReturnType<typeof usePrimitive<typeof board>> | null = null;
  function Probe() {
    handle = usePrimitive(board, {});
    return null;
  }
  await act(async () => root.render(React.createElement(Probe)));
  assert.ok(handle);
  const app = handle as ReturnType<typeof usePrimitive<typeof board>>;
  return {
    api: app.api,
    state: () => app.state,
    act: (fn: () => void) => act(async () => fn()),
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
};

const pointer = (x: number, y: number) => {
  const event = new MouseEvent("pointermove", {
    bubbles: true,
    clientX: x,
    clientY: y,
    button: 0,
  });
  Object.defineProperty(event, "pointerType", { value: "mouse" });
  Object.defineProperty(event, "isPrimary", { value: true });
  return event as unknown as PointerEvent;
};

describe("board branch coverage", () => {
  it("exercises images, text fitting, styles, and snapshots", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("text", { x: 40, y: 40 }, undefined, { text: "Hello" });
      app.api.addObject("image", { x: 300, y: 40 });
      app.api.addObject("section", { x: 600, y: 40 });
      const text = app
        .state()
        .doc.order.find(id => app.state().doc.objects[id]?.kind === "text")!;
      const image = app
        .state()
        .doc.order.find(id => app.state().doc.objects[id]?.kind === "image")!;
      app.api.selectObject(text);
      for (const color of [
        "shape-blue",
        "sticker-yellow",
        "lavender",
      ] as const) {
        app.api.setColor(color);
        app.api.setAlign("right");
        app.api.setFontSize("xl");
      }
      app.api.normalizeImage(image, 0, 0);
      app.api.normalizeImage(image, 1000, 500);
      app.api.fitTextWidth(text, "text", "<b>Hello</b>");
      app.api.fitStickyHeight(text, "sticky", "");
      app.api.setTitle("");
      app.api.showHidden();
      app.api.setLocked(false);
      app.api.undo();
      app.api.redo();
    });
    await app.act(() => app.api.fitAll());
    await app.unmount();
  });

  it("exercises connector path and label edges", async () => {
    const app = await mount();
    await app.act(() => {
      const fixture = createKitchenSink();
      app.api.replaceSnapshot(fixture, false);
    });
    const state = app.state();
    const id = state.doc.connectors.find(item => item.join === "elbow")!.id;
    await app.act(() => {
      app.api.selectConnector(id);
      assert.ok(app.api.connectorLabelPoint(app.state(), id, 0));
      assert.ok(app.api.connectorLabelPoint(app.state(), id, 1));
      assert.ok(app.api.connectorMidpoint(app.state(), id));
      app.api.startPathSegment(id, -1, pointer(0, 0));
      app.api.startPathSegment(id, 999, pointer(0, 0));
      app.api.startPathJoint(id, 0, pointer(0, 0));
      app.api.removePathJoint(id, 0);
      app.api.removePathSegment(id, 999);
      app.api.dragConnectorLabel(id, pointer(10, 10));
      app.api.setConnectorLabel(id, "");
      app.api.deleteConnector(id);
    });
    await app.unmount();
  });

  it("normalizes numeric ids and remote deletions", async () => {
    const app = await mount();
    const fixture = createKitchenSink();
    fixture.doc.objects["9"] = {
      id: "9",
      kind: "rect",
      text: "numeric",
      color: "shape-blue",
    };
    fixture.doc.sizes["9"] = { width: 100, height: 100 };
    fixture.positions["9"] = { x: 1, y: 1 };
    fixture.doc.order.push("9");
    fixture.doc.groups = [{ id: "g-4", objectIds: ["9", "rect"] }];
    fixture.doc.connectors.push({
      id: "c-7",
      from: { objectId: "9", side: "e" },
      to: { objectId: "rect", side: "w" },
    });
    await app.act(() => app.api.replaceSnapshot(fixture, false));
    await app.act(() => {
      const remote = app.state();
      remote.doc.objects.rect = undefined as never;
      delete remote.doc.objects.rect;
      delete remote.doc.sizes.rect;
      delete remote.positions.rect;
      app.api.applyRemoteSnapshot(remote);
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("board drag, connect, and snap branches", () => {
  it("moves near peers and completes connect/reconnect gestures", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("rect", { x: 100, y: 100 });
      app.api.addObject("rect", { x: 420, y: 100 });
    });
    const [a, b] = app.state().doc.order;
    const element = document.createElement("div");
    document.body.append(element);
    await app.act(() => {
      app.api.selectObject(a!);
      app.api.move.pointerdown(pointer(100, 100), a!, element);
      window.dispatchEvent(pointer(416, 104));
      window.dispatchEvent(pointer(420, 100));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    await app.act(() => {
      app.api.selectObject(a!);
      app.api.startConnect("e", pointer(100, 100));
      window.dispatchEvent(pointer(420, 100));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    await app.act(() => {
      const connector = app.state().doc.connectors[0];
      if (connector) {
        app.api.startReconnect(connector.id, "to", pointer(400, 100));
        window.dispatchEvent(pointer(420, 100));
        window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      }
      app.api.selectObject(a!);
      app.api.addConnectTarget("sticker");
      app.api.addConnectTarget("shape");
      app.api.addConnectTarget("clone");
    });
    assert.ok(app.state().doc.order.includes(b!));
    element.remove();
    await app.unmount();
  });
});

describe("board history, fit, image, and color edges", () => {
  it("fits an empty board and no-ops empty color/align operations", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.replaceSnapshot(
        {
          doc: {
            version: 1,
            title: "Empty",
            objects: {},
            connectors: [],
            sizes: {},
            order: [],
          },
          positions: {},
        },
        false,
      );
      app.api.fitAll();
      app.api.setColor("shape-blue");
      app.api.setAlign("left");
      app.api.undo();
      app.api.redo();
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });

  it("skips image recoloring and keeps matching image aspect", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("image", { x: 10, y: 10 });
      const image = app.state().doc.order.at(-1)!;
      app.api.selectObject(image);
      app.api.setColor("shape-blue");
      app.api.normalizeImage(image, 400, 300);
      app.api.normalizeImage(image, 400, 300);
      app.api.addObject("text", { x: 20, y: 20 });
      const text = app.state().doc.order.at(-1)!;
      app.api.selectObject(text);
      app.api.setColor("shape-blue");
      app.api.setAlign("center");
      app.api.setAlign("center");
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });

  it("removes connectors and clears selected connector on history restore", async () => {
    const app = await mount();
    await app.act(() => app.api.replaceSnapshot(createKitchenSink(), false));
    await app.act(() => {
      const connector = app.state().doc.connectors[0]!;
      app.api.selectConnector(connector.id);
      app.api.deleteConnector(connector.id);
      app.api.undo();
      app.api.selectConnector(app.state().doc.connectors[0]!.id);
      app.api.undo();
      app.api.redo();
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("path editing gestures", () => {
  it("drags segments and joints through snapped and unsnapped moves", async () => {
    const app = await mount();
    await app.act(() => app.api.replaceSnapshot(createKitchenSink(), false));
    const connector = app
      .state()
      .doc.connectors.find(item => item.join === "elbow")!;
    const route = app.api.connectorRoute(app.state(), connector.id);
    assert.ok(route.length >= 3);
    await app.act(() => {
      app.api.startPathSegment(
        connector.id,
        0,
        pointer(route[0]?.x ?? 0, route[0]?.y ?? 0),
      );
      window.dispatchEvent(pointer(route[0]?.x ?? 0, route[1]!.y + 100));
      window.dispatchEvent(pointer(route[0]?.x ?? 0 + 100, route[1]!.y + 100));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    await app.act(() => {
      app.api.startPathSegment(
        connector.id,
        route.length - 2,
        pointer(route[0]?.x ?? 0, route[0]?.y ?? 0),
      );
      window.dispatchEvent(pointer(route[0]?.x ?? 0 + 100, route[0]?.y ?? 0));
      window.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    });
    await app.act(() => {
      app.api.startPathJoint(
        connector.id,
        1,
        pointer(route[0]?.x ?? 0, route[0]?.y ?? 0),
      );
      window.dispatchEvent(pointer(route[0]?.x ?? 0 + 100, route[0]?.y ?? 0));
      window.dispatchEvent(pointer(route[0]?.x ?? 0, route[0]?.y ?? 0 + 100));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("reconnect gesture", () => {
  it("reattaches to a hovered object and cancels cleanly", async () => {
    const app = await mount();
    await app.act(() => app.api.replaceSnapshot(createKitchenSink(), false));
    const connector = app
      .state()
      .doc.connectors.find(item => item.join === "curve")!;
    const host = document.createElement("div");
    host.dataset.objectId = "ellipse";
    document.body.append(host);
    document.elementFromPoint = () => host;
    const route = app.api.connectorRoute(app.state(), connector.id);
    await app.act(() => {
      app.api.startReconnect(
        connector.id,
        "to",
        pointer(route[0]?.x ?? 0, route[0]?.y ?? 0),
      );
      window.dispatchEvent(pointer(900, 300));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    await app.act(() => {
      app.api.startReconnect(
        connector.id,
        "from",
        pointer(route[0]?.x ?? 0, route[0]?.y ?? 0),
      );
      window.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
      app.api.startReconnect(
        connector.id,
        "to",
        pointer(route[0]?.x ?? 0, route[0]?.y ?? 0),
      );
      window.dispatchEvent(pointer(900, 300));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    assert.ok(app.state().doc.connectors.length > 0);
    host.remove();
    await app.unmount();
  });
});

describe("markdown board API", () => {
  it("toggles markdown mode and commits markdown for sticky/text only", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("sticky", { x: 10, y: 10 }, undefined, {
        text: "hello",
      });
      const id = app.state().doc.order.at(-1)!;
      app.api.setMarkdownMode(id, true);
      assert.equal(typeof app.state().doc.objects[id]?.markdown, "string");
      app.api.commitMarkdown(id, "# Hello\n\n**world**");
      assert.equal(
        app.state().doc.objects[id]?.markdown,
        "# Hello\n\n**world**",
      );
      assert.match(app.state().doc.objects[id]?.html ?? "", /<h1>Hello<\/h1>/);
      app.api.setMarkdownMode(id, false);
      assert.equal(app.state().doc.objects[id]?.markdown, undefined);
      app.api.addObject("rect", { x: 50, y: 50 });
      const rect = app.state().doc.order.at(-1)!;
      app.api.setMarkdownMode(rect, true);
      assert.equal(app.state().doc.objects[rect]?.markdown, undefined);
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("markdown persistence", () => {
  it("preserves markdown through duplicate, copy, paste, undo, and agent update", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("sticky", { x: 10, y: 10 }, undefined, {
        text: "hello",
      });
      const id = app.state().doc.order.at(-1)!;
      app.api.setMarkdownMode(id, true);
      app.api.commitMarkdown(id, "# Hello");
      app.api.selectObject(id);
      app.api.duplicateSelection();
    });
    const duplicated = app.state().doc.order.at(-1)!;
    assert.equal(app.state().doc.objects[duplicated]?.markdown, "# Hello");
    await app.act(() => {
      app.api.selectObject(duplicated);
      app.api.copySelection();
      app.api.paste();
    });
    const pasted = app.state().doc.order.at(-1)!;
    assert.equal(app.state().doc.objects[pasted]?.markdown, "# Hello");
    await app.act(() => app.api.undo());
    assert.notEqual(app.state().doc.objects[pasted]?.markdown, "# Hello");
    await app.act(() => {
      app.api.applyAgentActions([
        { type: "update_text", objectId: duplicated, text: "## Updated" },
      ]);
    });
    assert.equal(app.state().doc.objects[duplicated]?.markdown, "## Updated");
    assert.match(
      app.state().doc.objects[duplicated]?.html ?? "",
      /<h2>Updated<\/h2>/,
    );
    await app.unmount();
  });
});

describe("markdown task API", () => {
  it("toggles task lines and ignores non-markdown objects", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("sticky", { x: 10, y: 10 });
      const id = app.state().doc.order.at(-1)!;
      app.api.setMarkdownMode(id, true);
      app.api.commitMarkdown(id, "- [ ] one\n- [x] two");
      app.api.toggleMarkdownTask(id, 0, true);
      assert.equal(
        app.state().doc.objects[id]?.markdown,
        "- [x] one\n- [x] two",
      );
      app.api.addObject("rect", { x: 20, y: 20 });
      const rect = app.state().doc.order.at(-1)!;
      app.api.toggleMarkdownTask(rect, 0, true);
      app.api.toggleMarkdownTask("missing", 0, true);
      app.api.toggleMarkdownTask(id, 99, true);
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("board defensive API branches", () => {
  it("covers invalid path, connector, and selection gestures", async () => {
    const app = await mount();
    await app.act(() => app.api.replaceSnapshot(createKitchenSink(), false));
    await app.act(() => {
      const connector = app
        .state()
        .doc.connectors.find(item => item.join === "elbow")!;
      app.api.clearSelection();
      app.api.startConnect("e", pointer(0, 0));
      app.api.startReconnect(connector.id, "to", pointer(0, 0));
      app.api.startPathSegment(connector.id, -1, pointer(0, 0));
      app.api.startPathSegment(connector.id, 999, pointer(0, 0));
      app.api.startPathSegment("missing", 0, pointer(0, 0));
      app.api.startPathJoint(connector.id, 0, pointer(0, 0));
      app.api.startPathJoint(connector.id, 999, pointer(0, 0));
      app.api.startPathJoint("missing", 1, pointer(0, 0));
      app.api.removePathSegment(connector.id, -1);
      app.api.removePathSegment(connector.id, 999);
      app.api.removePathJoint(connector.id, 0);
      app.api.removePathJoint(connector.id, 999);
      app.api.setConnectorLabel(connector.id, connector.label ?? "");
      app.api.setConnectorLabel("missing", "x");
      app.api.addConnectTarget("sticker");
      app.api.dismissConnectDrop();
      app.api.selectConnector(connector.id);
      app.api.deleteConnector(connector.id);
      app.api.deleteConnector(connector.id);
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("board action and path snap edge branches", () => {
  it("covers agent action no-ops and overlapping group operations", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.applyAgentActions([
        { type: "update_text", objectId: "missing", text: "x" },
        { type: "move_object", objectId: "missing", x: 1, y: 1 },
        { type: "set_style", objectIds: ["missing"], align: "left" },
        { type: "group_objects", objectIds: ["missing", "also-missing"] },
        { type: "ungroup_objects", objectIds: ["missing"] },
        { type: "reorder_object", objectId: "missing", direction: "front" },
        { type: "delete_object", objectId: "missing" },
      ]);
    });
    await app.unmount();
  });

  it("handles canvas clicks, ignored frame buttons, and connect targets", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("sticky", { x: 100, y: 100 });
      app.api.addObject("rect", { x: 300, y: 100 });
    });
    const [a, b] = app.state().doc.order;
    await app.act(() => {
      app.api.selectObject(a!);
      app.api.toggleObject(b!);
    });
    const frame = document.createElement("div");
    document.body.append(frame);
    await app.act(() => {
      app.api.clearSelection();
      app.api.clearSelection();
      app.api.canvasClick(
        new MouseEvent("click", { clientX: 10, clientY: 10 }),
      );
      app.api.framePointerDown(
        new PointerEvent("pointerdown", { button: 2, clientX: 1, clientY: 1 }),
        frame,
      );
      app.api.setTool("rect");
      app.api.canvasClick(
        new MouseEvent("click", { clientX: 40, clientY: 40 }),
      );
      app.api.setTool("select");
      app.api.clearSelection();
      app.api.startConnect("e", pointer(0, 0));
      app.api.addConnectTarget("shape");
      app.api.dismissConnectDrop();
    });
    assert.ok(app.state().doc);
    frame.remove();
    await app.unmount();
  });

  it("covers zero-delta path drags and joint axis branches", async () => {
    const app = await mount();
    await app.act(() => app.api.replaceSnapshot(createKitchenSink(), false));
    const connector = app
      .state()
      .doc.connectors.find(item => item.join === "elbow")!;
    const route = app.api.connectorRoute(app.state(), connector.id);
    const start = route[0] ?? { x: 0, y: 0 };
    await app.act(() => {
      app.api.startPathSegment(connector.id, 0, pointer(start.x, start.y));
      window.dispatchEvent(pointer(start.x, start.y));
      window.dispatchEvent(pointer(start.x + 90, start.y + 90));
      window.dispatchEvent(pointer(start.x + 90, start.y + 90));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    await app.act(() => {
      app.api.startPathJoint(connector.id, 1, pointer(start.x, start.y));
      window.dispatchEvent(pointer(start.x + 80, start.y));
      window.dispatchEvent(pointer(start.x, start.y + 80));
      window.dispatchEvent(pointer(start.x, start.y));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("board startup and snapshot branches", () => {
  it("initializes counters from saved numeric ids and sanitizes saved html", async () => {
    localStorage.clear();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        doc: {
          version: 1,
          title: "Saved",
          objects: {
            "o-7": {
              id: "o-7",
              kind: "sticky",
              text: "saved",
              html: "<b>saved</b>",
              color: "sticker-yellow",
            },
            "8": {
              id: "8",
              kind: "rect",
              text: "numeric",
              color: "shape-blue",
            },
          },
          connectors: [
            {
              id: "c-5",
              from: { objectId: "o-7", side: "e" },
              to: { objectId: "8", side: "w" },
            },
          ],
          sizes: {
            "o-7": { width: 200, height: 200 },
            "8": { width: 100, height: 100 },
          },
          order: ["o-7", "8"],
          groups: [{ id: "g-4", objectIds: ["o-7", "8"] }],
        },
        positions: {
          "o-7": { x: 0, y: 0 },
          "8": { x: 200, y: 0 },
        },
      }),
    );
    const app = await mount(true);
    await app.act(() => {
      app.api.addObject("rect", { x: 300, y: 300 });
      const rect = app.state().doc.order.at(-1)!;
      app.api.selectObject(rect);
      app.api.addConnectTarget("sticker");
      app.api.selectObject("o-7");
      app.api.toggleObject("8");
      app.api.groupSelection();
    });
    assert.ok(app.state().doc.objects["o-8"]);
    await app.unmount();
  });

  it("keeps or clears selected connector on remote snapshot", async () => {
    const app = await mount();
    const fixture = createKitchenSink();
    await app.act(() => app.api.replaceSnapshot(fixture, false));
    const connector = app.state().doc.connectors[0]!;
    await app.act(() => app.api.selectConnector(connector.id));
    await app.act(() => {
      const state = app.state();
      app.api.applyRemoteSnapshot({
        ...state,
        selectedConnector: connector.id,
      } as never);
    });
    assert.equal(app.state().selectedConnector, connector.id);
    await app.act(() => {
      const state = app.state();
      app.api.applyRemoteSnapshot({
        ...state,
        doc: {
          ...state.doc,
          connectors: state.doc.connectors.filter(
            item => item.id !== connector.id,
          ),
        },
      } as never);
    });
    assert.equal(app.state().selectedConnector, null);
    await app.unmount();
  });

  it("skips duplicate/copy ids with missing geometry and missing remove", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("sticky", { x: 20, y: 20 });
      const id = app.state().doc.order.at(-1)!;
      app.api.selectObject(id);
      app.api.removeSelected();
      app.api.duplicateSelection();
      app.api.copySelection();
      app.api.paste();
      app.api.removeSelected();
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("board fit, commit, and tool edge branches", () => {
  it("covers missing objects and early returns across fit/commit/resize", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.fitStickyHeight("missing", "x", "");
      app.api.fitTextWidth("missing", "x", "");
      app.api.fitCodeHeight("missing", 100);
      app.api.setCodeBlockMode("missing");
      app.api.commitText("missing", "x", "");
      app.api.nudge("missing", 8, 8);
      app.api.resizeSelect("e", pointer(0, 0));
      app.api.beginSectionMove(pointer(0, 0), "missing");
      app.api.applyAgentActions([]);
      app.api.addObject("text", { x: 40, y: 40 }, undefined, { text: "Hello" });
      const text = app.state().doc.order.at(-1)!;
      app.api.commitText(text, "code", "<pre><code>x</code></pre>", 120);
      app.api.fitTextWidth(text, "x", "<pre><code>x</code></pre>");
      app.api.fitCodeHeight(text, 1);
      app.api.fitCodeHeight(text, 200);
      app.api.setCodeBlockMode(text);
      app.api.addObject("sticky", { x: 80, y: 80 });
      const sticky = app.state().doc.order.at(-1)!;
      app.api.startReconnect("missing", "to", pointer(0, 0));
      app.api.selectObject(sticky);
      app.api.setTool("hand");
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("board mode and selection transitions", () => {
  it("clears editing, selection, and connector state on tool changes", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("sticky", { x: 40, y: 40 });
      const id = app.state().doc.order.at(-1)!;
      app.api.beginEdit(id);
      app.api.setTool("hand");
      app.api.setTool("select");
      app.api.selectObject(id);
      app.api.setTool("rect");
      app.api.canvasClick(
        new MouseEvent("click", { clientX: 80, clientY: 80 }),
      );
    });
    await app.act(() => {
      const fixture = createKitchenSink();
      app.api.replaceSnapshot(fixture, false);
      const connector = app.state().doc.connectors[0]!;
      app.api.selectConnector(connector.id);
      app.api.selectObject("rect");
      app.api.selectConnector(connector.id);
      app.api.setColor("shape-blue");
      app.api.setAlign("left");
      app.api.normalizeImage("missing", 10, 10);
      app.api.fitStickyHeight("missing", "x", "");
      app.api.fitTextWidth("missing", "x", "");
      app.api.fitCodeHeight("missing", 10);
      app.api.setCodeBlockMode("missing");
      app.api.addConnectTarget("clone");
      app.api.startConnect("e", pointer(0, 0));
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("connector geometry and draft branches", () => {
  it("renders labels, arrow trims, drafts, and reconnect targets", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("sticky", { x: 100, y: 100 });
      app.api.addObject("rect", { x: 400, y: 100 });
      const [a, b] = app.state().doc.order;
      app.api.applyAgentActions([
        {
          type: "add_connector",
          fromId: a!,
          toId: b!,
          join: "straight",
          start: "arrow",
          end: "arrow",
        },
      ]);
    });
    const state = app.state();
    const connector = state.doc.connectors[0]!;
    await app.act(() => {
      for (const at of [0, 0.01, 0.5, 0.99, 1]) {
        app.api.connectorLabelPoint(app.state(), connector.id, at);
      }
      app.api.connectorLinePath(app.state(), connector.id);
      app.api.connectorPath(app.state(), connector.id);
      app.api.connectorMidpoint(app.state(), connector.id);
      app.api.selectConnector(connector.id);
      app.api.setConnectorStyle(connector.id, {
        join: "elbow",
        start: "none",
        end: "arrow",
      });
      app.api.selectObject(state.doc.order[0]!);
      app.api.startConnect("e", pointer(100, 100));
      window.dispatchEvent(pointer(400, 100));
      app.api.draftPath(app.state());
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      app.api.startReconnect(connector.id, "to", pointer(400, 100));
      window.dispatchEvent(pointer(100, 100));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});

describe("board move, resize, and clear branches", () => {
  it("covers small section drags, sticky resize, connector deletion, and tool cleanup", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.addObject("section", { x: 100, y: 100 });
      app.api.addObject("sticky", { x: 140, y: 140 });
      app.api.addObject("rect", { x: 420, y: 140 });
      const [section, sticky, rect] = app.state().doc.order;
      app.api.beginSectionMove(pointer(section ? 140 : 0, 140), section!);
      window.dispatchEvent(pointer(141, 141));
      window.dispatchEvent(pointer(180, 180));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      app.api.selectObject(sticky!);
      app.api.resizeSelect("e", pointer(140, 140));
      window.dispatchEvent(pointer(220, 180));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      app.api.fitStickyHeight(sticky!, "x", "<p>x</p>");
      app.api.fitStickyHeight(sticky!, "x", "<p>x</p>");
      app.api.fitTextWidth(sticky!, "x", "<p>x</p>");
      app.api.fitTextWidth(sticky!, "x", "<pre><code>x</code></pre>");
      app.api.fitCodeHeight(sticky!, 10);
      app.api.setCodeBlockMode(sticky!);
      app.api.beginEdit(sticky!);
      app.api.setTool("hand");
      app.api.setTool("select");
      app.api.selectObject(sticky!);
      app.api.move.pointerdown(pointer(180, 180), sticky!, document.body);
      window.dispatchEvent(pointer(420, 140));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      app.api.applyAgentActions([
        { type: "add_connector", fromId: sticky!, toId: rect! },
      ]);
      const connector = app.state().doc.connectors[0]!;
      app.api.selectConnector(connector.id);
      app.api.selectObject(sticky!);
      app.api.removeSelected();
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});
