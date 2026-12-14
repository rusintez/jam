import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import { BoardEdgeCaps } from "../src/board/surface/board-edge-caps";
import { BoardEdgeMarkers } from "../src/board/surface/board-edges";
import { ConnectorMenu } from "../src/board/connectors/menus";
import { EDGE_COLORS } from "../src/board/model";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mountNode = async (node: React.ReactElement) => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(node));
  return {
    host,
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
};

const connector = {
  id: "edge-1",
  from: { objectId: "a", side: "e" as const },
  to: { objectId: "b", side: "w" as const },
  color: "shape-red" as const,
  start: "arrow" as const,
  end: "diamond" as const,
};

const board = {
  state: { doc: { connectors: [connector] }, connecting: null },
  api: {
    connectorPath: () => "M0 0 L100 0",
    draftPath: () => "M0 0 L10 10",
  },
};

describe("connector cap rendering", () => {
  it("uses explicit, color-specific marker fills instead of context-stroke", async () => {
    const view = await mountNode(
      <svg>
        <BoardEdgeMarkers />
        <BoardEdgeCaps board={board as never} />
      </svg>,
    );
    const marker = view.host.querySelector(
      "#board-cap-arrow-shape-red",
    ) as SVGMarkerElement | null;
    assert.ok(marker);
    assert.equal(marker.getAttribute("fill"), EDGE_COLORS["shape-red"].stroke);
    assert.equal(
      view.host.querySelectorAll("marker [fill='context-stroke']").length,
      0,
    );
    const cap = view.host.querySelector(
      ".board-edge-caps path",
    ) as SVGPathElement;
    assert.match(cap.getAttribute("marker-start") ?? "", /shape-red/);
    assert.match(cap.getAttribute("marker-end") ?? "", /shape-red/);
    await view.unmount();
  });
});

const menuApi = {
  connectorRoute: () => [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ],
  setConnectorStyle: () => undefined,
  deleteConnector: () => undefined,
};

const menuState = {
  selectedConnector: "edge-1",
  doc: { connectors: [connector] },
};

const mountMenu = () =>
  mountNode(
    <ConnectorMenu state={menuState as never} api={menuApi as never} />,
  );

describe("connector menu dismissal", () => {
  it("closes the popover on outside pointer input", async () => {
    const view = await mountMenu();
    const trigger = view.host.querySelector('[aria-label="Start cap"]')!;
    await act(async () =>
      trigger.dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );
    assert.ok(view.host.querySelector('[role="menu"]'));
    await act(async () => {
      document.body.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true }),
      );
    });
    assert.equal(view.host.querySelector('[role="menu"]'), null);
    await view.unmount();
  });

  it("closes on Escape and window blur", async () => {
    const view = await mountMenu();
    const trigger = view.host.querySelector('[aria-label="Start cap"]')!;
    await act(async () =>
      trigger.dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    assert.equal(view.host.querySelector('[role="menu"]'), null);
    await act(async () =>
      trigger.dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );
    await act(async () => window.dispatchEvent(new Event("blur")));
    assert.equal(view.host.querySelector('[role="menu"]'), null);
    await view.unmount();
  });
});
