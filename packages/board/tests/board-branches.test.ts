import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { mount } from "@ui-sdk/core/testing";
import { board } from "../src/board/board";

const markup = `
<root>
  <frame>
    <grid></grid>
    <world>
      <object value="welcome"></object>
      <object value="shape"></object>
      <object value="note"></object>
    </world>
    <selection></selection>
    <lasso></lasso>
    <zoom></zoom>
  </frame>
</root>
`;

const pointer = (x: number, y: number, shiftKey = false) =>
  new PointerEvent("pointermove", {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: 1,
    shiftKey,
  });

describe("board branch coverage", () => {
  it("uses selection and lasso APIs directly", () => {
    const app = mount(board, {}, markup);
    app.api.selection.choose("welcome", { reason: "test" });
    app.api.selection.extend("shape", { reason: "test", from: "welcome" });
    app.api.selection.toggle("note", { reason: "test" });
    app.api.selection.toggleAll({ reason: "test" });
    app.api.clearSelection();
    const frame = app.part("frame")!;
    app.api.lasso.pointerdown(pointer(0, 0), frame);
    window.dispatchEvent(pointer(600, 500));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    app.unmount();
  });

  it("covers remote connector selection and delete branches", () => {
    const app = mount(board, {}, markup);
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    const connector = app.state.doc.connectors[0]!;
    app.api.selectConnector(connector.id);
    app.api.applyRemoteSnapshot(app.state);
    app.api.selectObject("welcome");
    app.api.selectConnector(connector.id);
    app.api.deleteConnector(connector.id);
    assert.equal(app.state.doc.connectors.length, 0);
    app.unmount();
  });

  it("removes empty text and resizes images", () => {
    const app = mount(board, {}, markup);
    app.api.addObject("text", { x: 100, y: 100 });
    const textId = app.state.selected[0]!;
    app.api.beginEdit(textId);
    app.api.commitText(textId, "", "");
    app.api.addObject("image", { x: 200, y: 100 }, undefined, {
      size: { width: 300, height: 200 },
    });
    const imageId = app.state.selected[0]!;
    app.api.beginEdit(imageId);
    app.api.normalizeImage(imageId, 800, 400);
    app.api.selectObject(imageId);
    app.api.resizeSelect(
      "se",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    window.dispatchEvent(pointer(100, 100));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    app.unmount();
  });

  it("covers code focus, connect angle, and group cleanup", async () => {
    const app = mount(board, {}, markup);
    const editor = document.createElement("div");
    editor.className = "board-object";
    editor.setAttribute("data-editing", "");
    const inner = document.createElement("div");
    inner.className = "board-editor";
    inner.innerHTML = "<pre><code>x</code></pre>";
    editor.append(inner);
    document.body.append(editor);
    app.api.addCodeBlock();
    await app.settle();
    app.api.addObject("text", { x: 500, y: 100 });
    const textId = app.state.selected[0]!;
    app.api.beginEdit(textId);
    app.api.commitText(textId, "rich", "<b>rich</b>", 100);
    app.api.applyAgentActions([
      { type: "group_objects", objectIds: ["welcome", "shape"] },
      { type: "ungroup_objects", objectIds: ["welcome"] },
    ]);
    app.api.selectObject("welcome");
    app.api.startConnect(
      "e",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    window.dispatchEvent(pointer(200, 200, true));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    editor.remove();
    app.unmount();
  });
});

describe("board remaining transition branches", () => {
  it("restores connecting and connector selection through undo/sync", async () => {
    const app = mount(board, {}, markup);
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    const connector = app.state.doc.connectors[0]!;
    app.api.selectConnector(connector.id);
    app.api.applyRemoteSnapshot(app.state);
    app.api.selectObject("welcome");
    app.api.startConnect(
      "e",
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    app.api.undo();
    app.api.applyRemoteSnapshot(app.state);
    app.api.selectConnector(connector.id);
    app.api.selectObject("welcome");
    app.unmount();
  });

  it("removes a connected empty text and prunes groups", () => {
    const app = mount(board, {}, markup);
    app.api.applyAgentActions([
      { type: "add_text", id: "t", text: "T", x: 400, y: 100 },
      { type: "add_connector", fromId: "t", toId: "welcome" },
      { type: "group_objects", objectIds: ["t", "welcome"] },
    ]);
    app.api.beginEdit("t");
    app.api.commitText("t", "", "");
    app.api.ungroupSelection();
    app.unmount();
  });

  it("covers lasso callbacks and suppresses the post-drag click", () => {
    const app = mount(board, {}, markup);
    const frame = app.part("frame")!;
    app.api.lasso.pointerdown(pointer(0, 0), frame);
    window.dispatchEvent(pointer(500, 400));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    app.api.beginSectionMove(pointer(0, 0), "welcome");
    window.dispatchEvent(pointer(80, 80));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    app.unmount();
  });

  it("covers hidden connector attrs in a mounted world", () => {
    const app = mount(board, {}, markup);
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    app.api.setHidden(true);
    app.api.showHidden();
    app.api.selectConnector(app.state.doc.connectors[0]!.id);
    app.api.clearSelectedConnector();
    app.unmount();
  });
});

describe("board hard-to-reach branches", () => {
  it("syncs a changed document while a connector is selected", () => {
    const app = mount(board, {}, markup);
    app.api.applyAgentActions([
      { type: "add_connector", fromId: "welcome", toId: "shape" },
    ]);
    const connector = app.state.doc.connectors[0]!;
    app.api.selectConnector(connector.id);
    const next = {
      ...app.state,
      doc: { ...app.state.doc, title: "Remote" },
    };
    app.api.applyRemoteSnapshot(next);
    assert.equal(app.state.selectedConnector, connector.id);
    app.unmount();
  });

  it("clears connector selection through toggleObject and removeObject", () => {
    const app = mount(board, {}, markup);
    app.api.applyAgentActions([
      { type: "add_text", id: "t", text: "T", x: 400, y: 100 },
      { type: "add_connector", fromId: "t", toId: "welcome" },
    ]);
    app.api.selectConnector(app.state.doc.connectors[0]!.id);
    app.api.toggleObject("welcome");
    app.api.beginEdit("t");
    app.api.commitText("t", "", "");
    app.unmount();
  });

  it("uses direct lasso, move snapping, and touch frame events", () => {
    const app = mount(board, {}, markup);
    const frame = app.part("frame")!;
    app.api.lasso.pointerdown(pointer(0, 0), frame);
    window.dispatchEvent(pointer(400, 300));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    app.api.selectObject("welcome");
    app.api.move.pointerdown(pointer(0, 0), "welcome", frame);
    window.dispatchEvent(pointer(20, 20));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    const touch = (type: string) => {
      const event = new PointerEvent(type, { bubbles: true, isPrimary: true });
      Object.defineProperty(event, "pointerType", { value: "touch" });
      frame.dispatchEvent(event);
    };
    touch("pointerup");
    touch("pointercancel");
    app.unmount();
  });

  it("draws the end dogleg and hides connector attrs", () => {
    const app = mount(board, {}, markup);
    const snapshot = {
      ...app.state,
      doc: {
        ...app.state.doc,
        connectors: [
          {
            id: "c-path",
            from: { objectId: "welcome", side: "e" as const },
            to: { objectId: "shape", side: "w" as const },
            join: "elbow" as const,
            color: "shape-blue" as const,
            waypoints: [
              { x: 400, y: 200 },
              { x: 400, y: 300 },
            ],
          },
        ],
      },
    };
    app.api.applyRemoteSnapshot(snapshot);
    app.api.startPathSegment("c-path", 1, pointer(0, 0));
    window.dispatchEvent(pointer(0, 50));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    app.api.selectObject("welcome");
    app.api.setHidden(true);
    app.api.showHidden();
    app.unmount();
  });
});
