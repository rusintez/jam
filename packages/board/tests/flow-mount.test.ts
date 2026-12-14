import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { mount } from "@ui-sdk/core/testing";
import { flow } from "../src/flow/flow";

const markup = `
<root>
  <frame>
    <grid></grid>
    <world>
      <node value="intake">
        <port value="intake:out"></port>
      </node>
      <node value="lookup">
        <port value="lookup:in"></port>
      </node>
      <node value="draft"></node>
      <handle id="h1" box="intake" handle="se"></handle>
    </world>
    <lasso></lasso>
    <zoom></zoom>
  </frame>
</root>
`;

describe("flow primitive mount", () => {
  it("renders nodes and ports and edits selection", async () => {
    const app = mount(flow, {}, markup);
    const intake = app.part("node", "intake")!;
    const lookup = app.part("node", "lookup")!;
    assert.ok(intake && lookup);
    await app.click(intake);
    assert.deepEqual(app.state.selected, ["intake"]);
    const before = app.state.boxes.intake;
    await app.drag(intake, { by: { x: 80, y: 40 } });
    assert.notDeepEqual(app.state.boxes.intake, before);
    await app.keys("Escape");
    app.api.selection.toggle("lookup", { reason: "test" });
    app.api.clearSelection();
    app.unmount();
  });

  it("connects via ports and keyboard", async () => {
    const app = mount(flow, {}, markup);
    const out = app.part("port", "intake:out")!;
    const input = app.part("port", "lookup:in")!;
    assert.ok(out && input);
    await app.drag(out, { to: input });
    await app.keys("Escape");
    app.api.startConnection("intake");
    app.api.connect.keydown(new KeyboardEvent("keydown", { key: "Escape" }));
    app.unmount();
  });

  it("handles frame keys and add/reset/tidy", async () => {
    const app = mount(flow, {}, markup);
    const frame = app.part("frame")!;
    await app.click(frame);
    await app.keys("a");
    app.api.addNode("agent");
    app.api.tidy();
    app.api.reset();
    app.api.run("add");
    app.api.run("zoom-in");
    app.api.fitAll();
    app.api.closeMenu();
    await app.settle();
    app.unmount();
  });
});

describe("flow layout edge cases", () => {
  it("runs every toolbar action and deletes keyboard selections", async () => {
    const app = mount(flow, {}, markup);
    for (const action of [
      "add",
      "zoom-in",
      "zoom-out",
      "fit",
      "tidy",
      "delete",
      "reset",
    ]) {
      app.api.run(action);
    }
    app.api.addNode("human");
    app.api.selectEdge(
      `${app.state.edges[0]!.from}->${app.state.edges[0]!.to}`,
    );
    app.api.run("delete");
    app.api.addNode("output");
    app.api.selection.toggleAll({ reason: "test" });
    app.api.removeSelected();
    const frame = app.part("frame")!;
    frame.focus();
    await app.keys("Delete", "Backspace", "Escape", "a");
    app.unmount();
  });

  it("tidies disconnected nodes and clears edge selection", async () => {
    const app = mount(flow, {}, markup);
    app.api.addNode("agent");
    app.api.addNode("trigger");
    app.api.tidy();
    app.api.selectEdge(
      `${app.state.edges[0]!.from}->${app.state.edges[0]!.to}`,
    );
    app.api.clearSelection();
    app.api.reset();
    app.api.tidy();
    app.unmount();
  });
});

describe("flow lasso and handle slots", () => {
  it("lasso-selects from the frame and resizes with a handle", async () => {
    const app = mount(flow, {}, markup);
    const frame = app.part("frame")!;
    await app.drag(frame, { by: { x: 200, y: 160 } });
    const handle = app.part("handle", "h1")!;
    assert.ok(handle);
    await app.drag(handle, { by: { x: 20, y: 20 } });
    await app.keys("Escape");
    app.unmount();
  });
});

describe("flow empty and popup branches", () => {
  it("handles an empty board and an unknown action", async () => {
    const app = mount(flow, {}, markup);
    app.api.selection.toggleAll({ reason: "test" });
    app.api.removeSelected();
    app.api.fitAll();
    app.api.tidy();
    app.api.run("unknown");
    app.api.run("delete");
    app.api.reset();
    app.api.closeMenu();
    app.unmount();
  });
});

describe("flow node and handle keydown branches", () => {
  it("handles node keys, select-all, and handle keys", async () => {
    const app = mount(flow, {}, markup);
    const intake = app.part("node", "intake")!;
    await app.click(intake);
    await app.keys("Enter", "Escape");
    await app.keys("Space");
    await app.keys("Delete");
    const frame = app.part("frame")!;
    frame.focus();
    await app.keys("Meta+a");
    const handle = app.part("handle", "h1")!;
    handle.focus();
    await app.keys("ArrowRight", "Shift+ArrowRight");
    app.unmount();
  });
});

describe("flow slot guard handlers", () => {
  it("handles node modifier presses, key commands, and focus", async () => {
    const app = mount(flow, {}, markup);
    const node = app.part("node", "intake")!;
    const frame = app.part("frame")!;
    node.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 2,
        clientX: 10,
        clientY: 10,
      }),
    );
    node.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        shiftKey: true,
        clientX: 10,
        clientY: 10,
      }),
    );
    node.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        metaKey: true,
        clientX: 10,
        clientY: 10,
      }),
    );
    node.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    node.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    node.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    node.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );
    frame.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 2,
        clientX: 5,
        clientY: 5,
      }),
    );
    frame.dispatchEvent(
      new KeyboardEvent("keydown", { key: "x", bubbles: true }),
    );
    await app.settle();
    app.unmount();
  });
});
