import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { mount } from "@ui-sdk/core/testing";
import { board } from "../src/board/board";

const markup = (connector = "") => `
<root>
  <frame>
    <grid></grid>
    <world>
      <object value="welcome"></object>
      <object value="shape"></object>
      <object value="note"></object>
      ${connector ? `<connector value="${connector}"></connector>` : ""}
    </world>
    <selection></selection>
    <lasso></lasso>
    <zoom></zoom>
  </frame>
</root>
`;

const pointer = (x: number, y: number) =>
  new PointerEvent("pointermove", {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: 1,
  });

describe("board primitive mount", () => {
  it("binds object and frame slots", async () => {
    const app = mount(board, {}, markup());
    const welcome = app.part("object", "welcome")!;
    assert.ok(welcome);
    await app.click(welcome);
    assert.deepEqual(app.state.selected, ["welcome"]);
    await app.click(app.part("object", "shape")!);
    assert.deepEqual(app.state.selected, ["shape"]);
    const frame = app.part("frame")!;
    app.api.setTool("sticky");
    app.api.setTool("rect");
    app.api.framePointerDown(
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 100,
        clientY: 100,
        button: 0,
        buttons: 1,
      }),
      frame,
    );
    window.dispatchEvent(pointer(220, 220));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    assert.ok(Object.keys(app.state.doc.objects).length > 3);
    app.unmount();
  });

  it("renders connectors and selection slots", async () => {
    const app = mount(board, {}, markup());
    app.api.applyAgentActions([
      {
        type: "add_connector",
        fromId: "welcome",
        toId: "shape",
        label: "edge",
      },
    ]);
    const connector = app.state.doc.connectors[0]!;
    const app2 = mount(board, {}, markup(connector.id));
    const path = app2.part("connector", connector.id)!;
    assert.ok(path);
    app2.api.selectConnector(connector.id);
    assert.equal(app2.state.selectedConnector, connector.id);
    app2.unmount();
    app.unmount();
  });
});

describe("board mounted interactions", () => {
  it("drags objects and edits keyboard state", async () => {
    const app = mount(board, {}, markup());
    const welcome = app.part("object", "welcome")!;
    const before = app.state.positions.welcome!;
    await app.drag(welcome, { by: { x: 80, y: 40 } });
    assert.notDeepEqual(app.state.positions.welcome, before);
    await app.click(welcome);
    await app.keys("Escape");
    await app.keys("ArrowRight", "Shift+ArrowRight");
    const frame = app.part("frame")!;
    await app.click(frame);
    await app.click(welcome);
    await app.hover(welcome);
    assert.ok(app.state.doc);
    app.unmount();
  });

  it("drags a shape out of the frame and then removes it", async () => {
    const app = mount(board, {}, markup());
    app.api.setTool("ellipse");
    const frame = app.part("frame")!;
    await app.drag(frame, { by: { x: 160, y: 100 } });
    assert.ok(Object.keys(app.state.doc.objects).length > 3);
    const created = app.state.doc.order.at(-1)!;
    assert.ok(app.state.doc.objects[created]);
    app.api.selectObject(created);
    app.api.removeSelected();
    assert.equal(app.state.doc.objects[created], undefined);
    app.unmount();
  });
});

describe("board image, frame, and hidden slots", () => {
  it("adds and normalizes images and resizes them", async () => {
    const app = mount(board, {}, markup());
    app.api.addImage("data:image/png;base64,AA==", 800, 600, {
      x: 100,
      y: 100,
    });
    const imageId = app.state.doc.order.at(-1)!;
    app.api.normalizeImage(imageId, 400, 800);
    app.api.selectObject(imageId);
    app.api.resizeSelect(
      "nw",
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 0,
        clientY: 0,
      }),
    );
    window.dispatchEvent(pointer(100, 100));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    app.api.addImage(
      "/api/assets/a/b",
      320,
      200,
      { x: 10, y: 10 },
      "Alt",
      true,
    );
    app.api.addImage("https://invalid.example/x.png", 10, 10);
    app.unmount();
  });

  it("handles frame mount, keys, hides, and connector slots", async () => {
    const app = mount(board, {}, markup());
    await app.settle();
    const frame = app.part("frame")!;
    frame.focus();
    await app.keys("v", "s", "t", "Escape");
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    app.api.setHidden(true);
    app.api.showHidden();
    app.api.setLocked(true);
    assert.ok(app.state.doc);
    app.unmount();
  });

  it("adds a connect target after a drop", async () => {
    const app = mount(board, {}, markup());
    app.api.selectObject("welcome");
    const target = app.part("object", "shape")!;
    document.elementFromPoint = () => target;
    app.api.startConnect(
      "e",
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 0,
        clientY: 0,
      }),
    );
    window.dispatchEvent(pointer(1300, 380));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    app.api.addConnectTarget("clone");
    app.api.addConnectTarget("sticker");
    app.unmount();
  });
});

describe("board selection and hidden slot branches", () => {
  it("keeps connector selection through snapshots and undo", async () => {
    const app = mount(board, {}, markup());
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    const connector = app.state.doc.connectors[0]!;
    app.api.selectConnector(connector.id);
    app.api.applyRemoteSnapshot(app.state);
    assert.equal(app.state.selectedConnector, connector.id);
    app.api.undo();
    app.api.redo();
    app.api.setHidden(true);
    app.api.showHidden();
    app.api.selectObject("welcome");
    app.api.startConnect(
      "e",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    app.api.draftPath(app.state);
    app.api.cancelConnect();
    app.api.removeSelected();
    app.api.undo();
    app.unmount();
  });

  it("adds and cancels a create draft via keyboard", async () => {
    const app = mount(board, {}, markup());
    const frame = app.part("frame")!;
    app.api.setTool("rect");
    app.api.framePointerDown(
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 100,
        clientY: 100,
      }),
      frame,
    );
    window.dispatchEvent(pointer(160, 160));
    app.api.keyDown(new KeyboardEvent("keydown", { key: "Escape" }));
    app.api.framePointerDown(
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 100,
        clientY: 100,
      }),
      frame,
    );
    window.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true }));
    app.unmount();
  });
});

describe("board transient interaction cleanup", () => {
  it("lassos, cancels connecting and reconnecting, and clears connector selection", async () => {
    const app = mount(board, {}, markup());
    const frame = app.part("frame")!;
    await app.drag(frame, { by: { x: 500, y: 400 } });
    app.api.selectObject("welcome");
    app.api.startConnect(
      "e",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    window.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true }));
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    const connector = app.state.doc.connectors[0]!;
    app.api.startReconnect(
      connector.id,
      "to",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    window.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true }));
    app.api.selectConnector(connector.id);
    app.api.selectObject("welcome");
    app.api.commitText("welcome", "", "");
    app.unmount();
  });

  it("renders hidden connector attrs and touch frame cleanup", async () => {
    const app = mount(board, {}, markup());
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    app.api.setHidden(true);
    const frame = app.part("frame")!;
    const touch = (type: string) => {
      const event = new PointerEvent(type, { bubbles: true, isPrimary: true });
      Object.defineProperty(event, "pointerType", { value: "touch" });
      frame.dispatchEvent(event);
    };
    touch("pointerup");
    touch("pointercancel");
    app.api.showHidden();
    app.unmount();
  });
});

describe("board object slot keydown branches", () => {
  it("edits, nudges, duplicates, clears, and deletes from the keyboard", async () => {
    const app = mount(board, {}, markup());
    const welcome = app.part("object", "welcome")!;
    await app.click(welcome);
    await app.keys("Enter");
    await app.keys("Escape");
    await app.keys("ArrowRight", "Shift+ArrowLeft");
    await app.keys("Meta+d");
    await app.click(app.part("object", "shape")!);
    await app.keys("Delete");
    await app.keys("F2");
    await app.keys("Escape");
    app.unmount();
  });
});

describe("board transient keydown and touch branches", () => {
  it("cancels connection/reconnection from focused objects", async () => {
    const app = mount(board, {}, markup());
    app.api.selectObject("welcome");
    app.api.startConnect(
      "e",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    const welcome = app.part("object", "welcome")!;
    welcome.focus();
    app.api.keyDown(new KeyboardEvent("keydown", { key: "Escape" }));
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    const connector = app.state.doc.connectors[0]!;
    app.api.startReconnect(
      connector.id,
      "to",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    app.api.keyDown(new KeyboardEvent("keydown", { key: "Escape" }));
    app.api.selectConnector(connector.id);
    app.api.keyDown(new KeyboardEvent("keydown", { key: "Delete" }));
    app.api.addObject("text", { x: 300, y: 300 });
    const text = app.state.selected[0]!;
    app.api.beginEdit(text);
    app.api.commitText(text, "same", "", 100);
    app.unmount();
  });
});

describe("board object keydown during connectors", () => {
  it("cancels connect/reconnect and deletes a connector from the object key handler", async () => {
    const app = mount(board, {}, markup());
    const welcome = app.part("object", "welcome")!;
    app.api.selectObject("welcome");
    app.api.startConnect(
      "e",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    welcome.focus();
    await app.keys("Escape");
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    const connector = app.state.doc.connectors[0]!;
    app.api.startReconnect(
      connector.id,
      "to",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    welcome.focus();
    await app.keys("Escape");
    app.api.selectConnector(connector.id);
    welcome.focus();
    await app.keys("Delete");
    assert.equal(app.state.doc.connectors.length, 0);
    app.unmount();
  });
});
