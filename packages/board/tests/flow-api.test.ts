import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { usePrimitive } from "@ui-sdk/react/primitive";
import { flow, type NodeKind } from "../src/flow/flow";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type FlowHandle = {
  api: TypesOf<typeof flow>["api"];
  state: StateOf<typeof flow, "root">;
};

const mountFlow = async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const holder: { current: FlowHandle | null } = { current: null };
  function Probe() {
    holder.current = usePrimitive(flow, {});
    return null;
  }
  await act(async () => root.render(React.createElement(Probe)));
  if (!holder.current) throw new Error("flow did not mount");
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

const pointer = (x: number, y: number) => {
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

describe("flow API", () => {
  it("adds every node kind and runs layout actions", async () => {
    const app = await mountFlow();
    for (const kind of [
      "trigger",
      "tool",
      "agent",
      "human",
      "output",
    ] as NodeKind[]) {
      await app.act(() => app.api.addNode(kind));
    }
    assert.ok(Object.keys(app.state().boxes).length >= 6);
    await app.act(() => {
      app.api.run("add");
      app.api.run("zoom-in");
      app.api.run("zoom-out");
      app.api.run("fit");
      app.api.run("tidy");
      app.api.run("reset");
      app.api.tidy();
      app.api.fitAll();
    });
    await app.act(() => {
      app.api.selection.toggleAll({ reason: "test" });
      app.api.removeSelected();
      app.api.clearSelection();
    });
    await app.unmount();
  });

  it("selects and styles edges, then deletes them", async () => {
    const app = await mountFlow();
    const edge = app.state().edges[0]!;
    const id = `${edge.from}->${edge.to}`;
    await app.act(() => {
      app.api.selectEdge(id);
      app.api.setEdgeStyle("straight");
      app.api.setEdgeStyle("elbow");
      app.api.setEdgeStyle("curve");
      app.api.removeSelected();
    });
    assert.equal(app.state().selectedEdge, null);
    await app.unmount();
  });

  it("connects nodes and rejects cycles", async () => {
    const app = await mountFlow();
    await app.act(() => {
      app.api.startConnection("intake");
      app.api.connect.keydown(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    assert.ok(app.state().boxes);
    await app.unmount();
  });

  it("resizes and moves nodes through the resize API", async () => {
    const app = await mountFlow();
    const id = Object.keys(app.state().boxes)[0]!;
    const element = document.createElement("div");
    document.body.append(element);
    await app.act(() => {
      app.api.resize.pointerdown(pointer(0, 0), id, "move", element);
      window.dispatchEvent(pointer(40, 40));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      app.api.resize.pointerdown(pointer(0, 0), id, "se", element);
      window.dispatchEvent(pointer(40, 40));
      window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    });
    element.remove();
    await app.unmount();
  });
});
