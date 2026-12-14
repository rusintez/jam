import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import { usePrimitive } from "@ui-sdk/react/primitive";
import { board } from "../src/board/board";
import { createKitchenSink } from "../src/board/kitchen-sink";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mount = async () => {
  localStorage.clear();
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

describe("board edge API", () => {
  it("increments numeric object, connector, and group ids", async () => {
    const app = await mount();
    const fixture = createKitchenSink();
    fixture.doc.objects["o-7"] = {
      id: "o-7",
      kind: "rect",
      text: "n",
      color: "shape-blue",
    };
    fixture.doc.sizes["o-7"] = { width: 40, height: 40 };
    fixture.positions["o-7"] = { x: 0, y: 0 };
    fixture.doc.connectors.push({
      id: "c-5",
      from: { objectId: "o-7", side: "e" },
      to: { objectId: "rect", side: "w" },
    });
    fixture.doc.groups = [{ id: "g-4", objectIds: ["o-7", "rect"] }];
    await app.act(() => app.api.replaceSnapshot(fixture, false));
    await app.act(() => {
      app.api.addObject("rect", { x: 0, y: 0 });
      app.api.applyAgentActions([
        { type: "add_connector", fromId: "o-7", toId: "rect" },
      ]);
      app.api.selectObject("o-7");
      app.api.toggleObject("rect");
      app.api.groupSelection();
    });
    assert.ok(app.state().doc.objects["o-8"]);
    assert.ok(app.state().doc.connectors.length >= 2);
    await app.unmount();
  });

  it("survives missing geometry and invalid selections", async () => {
    const app = await mount();
    const fixture = createKitchenSink();
    fixture.doc.connectors.push({
      id: "broken",
      from: { objectId: "missing", side: "e" },
      to: { objectId: "rect", side: "w" },
    });
    await app.act(() => app.api.replaceSnapshot(fixture, false));
    await app.act(() => {
      const state = app.state();
      assert.equal(app.api.connectorPath(state, "broken"), "");
      assert.equal(app.api.connectorLinePath(state, "broken"), "");
      assert.equal(app.api.connectorMidpoint(state, "broken"), null);
      assert.equal(app.api.connectorLabelPoint(state, "broken", 0.5), null);
      assert.equal(app.api.connectorRoute(state, "broken").length, 0);
      app.api.selectConnector("broken");
      app.api.applyRemoteSnapshot({
        ...state,
        selectedConnector: "gone",
      } as never);
    });
    await app.unmount();
  });

  it("no-ops on missing objects, images, and connector patches", async () => {
    const app = await mount();
    await app.act(() => {
      app.api.selectObject("missing");
      app.api.removeSelected();
      app.api.normalizeImage("missing", 100, 100);
      app.api.setConnectorStyle("missing", { join: "curve" });
      app.api.setConnectorLabel("missing", "x");
      app.api.deleteConnector("missing");
      app.api.startReconnect("missing", "to", new PointerEvent("pointerdown"));
      app.api.removePathSegment("missing", 0);
      app.api.removePathJoint("missing", 0);
      app.api.dismissConnectDrop();
      app.api.clearSelectedConnector();
      app.api.cancelConnect();
      app.api.cancelReconnect();
      app.api.fitAll();
    });
    assert.ok(app.state().doc);
    await app.unmount();
  });
});
