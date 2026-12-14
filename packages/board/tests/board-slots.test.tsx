import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import { BoardApp } from "../src/board/BoardApp";
import { createKitchenSink } from "../src/board/kitchen-sink";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mount = async () => {
  const host = document.createElement("div");
  host.style.width = "1400px";
  host.style.height = "900px";
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(<BoardApp initialSnapshot={createKitchenSink()} />),
  );
  return { host, root };
};

const pointer = (
  target: EventTarget,
  type: "pointerdown" | "pointermove" | "pointerup",
  x = 200,
  y = 200,
  extra: Record<string, unknown> = {},
) => {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
  });
  for (const [name, value] of Object.entries(extra)) {
    Object.defineProperty(event, name, { configurable: true, value });
  }
  target.dispatchEvent(event);
  return event;
};

const key = (
  target: EventTarget,
  value: string,
  extra: Record<string, unknown> = {},
) =>
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key: value, bubbles: true, ...extra }),
  );

describe("board object slots", () => {
  it("handles locked, section, touch, keyboard, and duplicate paths", async () => {
    const { host, root } = await mount();
    const locked = host.querySelector("[data-locked]") as HTMLElement;
    const section = host.querySelector('[data-kind="section"]') as HTMLElement;
    const sticky = host.querySelector('[data-kind="sticky"]') as HTMLElement;
    assert.ok(locked && section && sticky);
    await act(async () => {
      pointer(locked, "pointerdown");
      pointer(section, "pointerdown");
      pointer(window, "pointermove", 260, 260);
      pointer(window, "pointerup", 260, 260);
      sticky.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      key(sticky, "Enter");
      key(sticky, "Escape");
      key(sticky, "ArrowRight");
      key(sticky, "ArrowDown", { shiftKey: true });
      key(sticky, "d", { metaKey: true });
    });
    assert.ok(host.querySelectorAll(".board-object").length > 0);
    await act(async () => {
      pointer(sticky, "pointerdown", 220, 220, {
        pointerType: "touch",
        isPrimary: true,
      });
      pointer(sticky, "pointerdown", 220, 220, {
        pointerType: "touch",
        isPrimary: true,
      });
    });
    await act(async () => {
      key(sticky, "Delete");
      key(sticky, "Backspace");
    });
    await act(async () => root.unmount());
    host.remove();
  });

  it("handles modifier selection and Escape clear", async () => {
    const { host, root } = await mount();
    const objects = host.querySelectorAll(".board-object");
    const first = objects[0] as HTMLElement;
    const second = objects[1] as HTMLElement;
    await act(async () => {
      pointer(first, "pointerdown");
      pointer(second, "pointerdown", 240, 240, { metaKey: true });
      pointer(second, "pointerdown", 240, 240, { shiftKey: true });
      key(first, "Escape");
    });
    await act(async () => root.unmount());
    host.remove();
  });
});

describe("board connector slots", () => {
  it("selects, labels, and deletes connectors through the DOM", async () => {
    const { host, root } = await mount();
    const hit = host.querySelector(".board-edge-hit") as SVGPathElement;
    const sticky = host.querySelector('[data-kind="sticky"]') as HTMLElement;
    assert.ok(hit && sticky);
    await act(async () => {
      pointer(hit, "pointerdown", 300, 300);
      hit.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    const label = host.querySelector(".board-edge-label-input");
    assert.ok(label);
    await act(async () => {
      key(label!, "Escape");
      pointer(hit, "pointerdown", 300, 300);
      key(sticky, "Delete");
    });
    await act(async () => root.unmount());
    host.remove();
  });
});

describe("board frame slots", () => {
  it("handles wheel, canvas click, create, and touch pan release", async () => {
    const { host, root } = await mount();
    const frame = host.querySelector(".board-frame") as HTMLElement;
    assert.ok(frame);
    await act(async () => {
      frame.dispatchEvent(
        new WheelEvent("wheel", { bubbles: true, deltaY: 40 }),
      );
      frame.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      pointer(frame, "pointerdown", 20, 20, {
        pointerType: "touch",
        isPrimary: true,
      });
      pointer(frame, "pointerup", 20, 20, {
        pointerType: "touch",
        isPrimary: true,
      });
      pointer(frame, "pointerdown", 20, 20, {
        pointerType: "touch",
        isPrimary: false,
      });
      frame.dispatchEvent(
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerType: "touch",
          isPrimary: true,
        }),
      );
    });
    const rectTool = host.querySelector('[aria-label="Rectangle (R)"]');
    await act(async () => {
      rectTool?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      pointer(frame, "pointerdown", 120, 120);
      pointer(window, "pointermove", 260, 220);
      pointer(window, "pointerup", 260, 220);
    });
    await act(async () => root.unmount());
    host.remove();
  });
});

describe("board object slot guards", () => {
  it("handles editing, non-select tools, connector clearing, and touch taps", async () => {
    const { host, root } = await mount();
    const sticky = host.querySelector('[data-kind="sticky"]') as HTMLElement;
    const hit = host.querySelector(".board-edge-hit") as SVGPathElement;
    assert.ok(sticky && hit);
    await act(async () => {
      sticky.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      pointer(sticky, "pointerdown");
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      pointer(hit, "pointerdown", 300, 300);
      pointer(sticky, "pointerdown", 220, 220);
      sticky.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          shiftKey: true,
          clientX: 220,
          clientY: 220,
        }),
      );
    });
    await act(async () => {
      pointer(sticky, "pointerdown", 220, 220, {
        pointerType: "touch",
        isPrimary: true,
      });
      pointer(sticky, "pointerdown", 220, 220, {
        pointerType: "touch",
        isPrimary: true,
      });
    });
    await act(async () => root.unmount());
    host.remove();
  });
});

describe("board slot handler guards", () => {
  it("covers tool guards, modifier selection, keyboard commands, and focus", async () => {
    const { host, root } = await mount();
    const sticky = host.querySelector('[data-kind="sticky"]') as HTMLElement;
    await act(async () =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "r" })),
    );
    await act(async () => pointer(sticky, "pointerdown"));
    await act(async () =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "v" })),
    );
    await act(async () => {
      sticky.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      pointer(sticky, "pointerdown", 220, 220, { metaKey: true });
      sticky.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
      );
      sticky.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
      );
      sticky.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "d",
          metaKey: true,
          bubbles: true,
        }),
      );
      sticky.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
      sticky.dispatchEvent(
        new KeyboardEvent("keydown", { key: "F2", bubbles: true }),
      );
      sticky.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    await act(async () => root.unmount());
    host.remove();
  });

  it("covers section touch taps and touch-pan guard", async () => {
    const { host, root } = await mount();
    const section = host.querySelector('[data-kind="section"]') as HTMLElement;
    const frame = host.querySelector(".board-frame") as HTMLElement;
    await act(async () => {
      pointer(frame, "pointerdown", 10, 10, {
        pointerType: "touch",
        isPrimary: true,
      });
      pointer(section, "pointerdown", 150, 150, {
        pointerType: "touch",
        isPrimary: false,
      });
    });
    await act(async () => {
      pointer(section, "pointerdown", 150, 150, {
        pointerType: "touch",
        isPrimary: true,
      });
      pointer(section, "pointerdown", 150, 150, {
        pointerType: "touch",
        isPrimary: true,
      });
    });
    await act(async () => root.unmount());
    host.remove();
  });

  it("hides connectors whose endpoints are hidden", async () => {
    const fixture = createKitchenSink();
    fixture.doc.connectors.push({
      id: "hidden-edge",
      from: { objectId: "hidden", side: "e" },
      to: { objectId: "rect", side: "w" },
    });
    const host = document.createElement("div");
    host.style.width = "1200px";
    host.style.height = "800px";
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<BoardApp initialSnapshot={fixture} />));
    assert.equal(host.querySelectorAll(".board-edge-hit").length, 8);
    await act(async () => root.unmount());
    host.remove();
  });
});
