import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import { createKitchenSink } from "../src/board/kitchen-sink";
import { BoardEdgeCaps } from "../src/board/surface/board-edge-caps";
import { BoardEdgeMarkers } from "../src/board/surface/board-edges";
import { EDGE_COLOR_IDS, KIND_LABEL, connectorStyle } from "../src/board/model";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe("kitchen sink board", () => {
  it("contains every object kind, a group, and connector style combination", () => {
    const { doc } = createKitchenSink();
    const kinds = new Set(
      Object.values(doc.objects).map(object => object.kind),
    );
    assert.deepEqual(kinds, new Set(Object.keys(KIND_LABEL)));
    assert.ok(doc.groups?.some(group => group.objectIds.length > 1));
    assert.ok(Object.values(doc.objects).some(object => object.locked));
    assert.ok(Object.values(doc.objects).some(object => object.hidden));
    const styles = doc.connectors.map(connectorStyle);
    assert.deepEqual(
      new Set(styles.map(style => style.join)),
      new Set(["straight", "curve", "elbow"]),
    );
    assert.deepEqual(
      new Set(styles.map(style => style.start)),
      new Set(["none", "arrow", "circle", "diamond"]),
    );
    assert.deepEqual(
      new Set(styles.map(style => style.end)),
      new Set(["arrow", "circle", "diamond"]),
    );
    assert.ok(doc.connectors.some(connector => connector.label));
    assert.ok(doc.connectors.some(connector => connector.waypoints?.length));
  });

  it("round-trips through JSON without losing objects or connectors", () => {
    const fixture = createKitchenSink();
    const restored = JSON.parse(JSON.stringify(fixture)) as typeof fixture;
    assert.deepEqual(restored, fixture);
  });

  it("renders a color-specific marker and cap for every connector", async () => {
    const fixture = createKitchenSink();
    const board = {
      state: { doc: fixture.doc, connecting: null },
      api: {
        connectorPath: () => "M0 0 L100 0",
        draftPath: () => "M0 0 L10 10",
      },
    };
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () =>
      root.render(
        <svg>
          <BoardEdgeMarkers />
          <BoardEdgeCaps board={board as never} />
        </svg>,
      ),
    );
    assert.equal(
      host.querySelectorAll("marker").length,
      EDGE_COLOR_IDS.length * 3 + 1,
    );
    assert.equal(
      host.querySelectorAll(".board-edge-caps path").length,
      fixture.doc.connectors.length,
    );
    for (const connector of fixture.doc.connectors) {
      const style = connectorStyle(connector);
      const marker = host.querySelector(
        `#board-cap-${style.end}-${style.color}`,
      );
      assert.ok(marker, `marker for ${connector.id}`);
    }
    await act(async () => root.unmount());
    host.remove();
  });
});

const connectionKey = (target: Element) => {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
  );
};

describe("kitchen sink board app", () => {
  it("mounts every visible object and connector in the real board UI", async () => {
    const { BoardApp } = await import("../src/board/BoardApp");
    const host = document.createElement("div");
    host.style.width = "1200px";
    host.style.height = "800px";
    document.body.append(host);
    const root = createRoot(host);
    await act(async () =>
      root.render(<BoardApp initialSnapshot={createKitchenSink()} />),
    );
    assert.ok(host.querySelectorAll(".board-object").length >= 6);
    assert.ok(host.querySelectorAll(".board-edge").length >= 3);
    const object = host.querySelector(".board-object") as HTMLElement;
    await act(async () => {
      object.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientX: 200,
          clientY: 200,
        }),
      );
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          clientX: 200,
          clientY: 200,
        }),
      );
    });
    await act(async () => {
      object.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      object.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    const section = host.querySelector('[data-kind="section"]') as HTMLElement;
    const locked = host.querySelector("[data-locked]") as HTMLElement;
    const connector = host.querySelector(".board-edge-hit") as SVGPathElement;
    await act(async () => {
      for (const target of [section, locked]) {
        target.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            button: 0,
            clientX: 200,
            clientY: 200,
          }),
        );
      }
      connector.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientX: 300,
          clientY: 300,
        }),
      );
      connectionKey(connector);
    });
    const frame = host.querySelector(".board-frame") as HTMLElement;
    await act(async () => {
      frame.dispatchEvent(
        new WheelEvent("wheel", { bubbles: true, deltaY: 10 }),
      );
      frame.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          clientX: 10,
          clientY: 10,
          pointerType: "touch",
          isPrimary: true,
        }),
      );
      frame.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          pointerType: "touch",
          isPrimary: true,
        }),
      );
    });
    await act(async () => root.unmount());
    host.remove();
  });
});
