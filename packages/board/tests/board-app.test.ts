import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";

import { BoardApp } from "../src/board/BoardApp";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
const pointer = (
  target: EventTarget,
  type: "pointerdown" | "pointermove" | "pointerup",
  x: number,
  y: number,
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
  Object.assign(event, extra);
  target.dispatchEvent(event);
  return event;
};

const mount = async () => {
  localStorage.clear();
  const host = document.createElement("div");
  host.style.width = "900px";
  host.style.height = "700px";
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(BoardApp)));
  return { host, root };
};

const click = async (element: Element | null) => {
  assert.ok(element, "expected element");
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

describe("board app interactions", () => {
  it("creates with a tool and drags/resizes the object", async () => {
    const { host, root } = await mount();
    const frame = host.querySelector(".board-frame")!;
    await click(host.querySelector('[aria-label="Sticky note (S)"]'));
    await act(async () => {
      frame.dispatchEvent(
        new MouseEvent("click", { bubbles: true, clientX: 120, clientY: 120 }),
      );
    });
    const objects = host.querySelectorAll(".board-object");
    assert.ok(objects.length > 0);
    const object = objects[objects.length - 1]!;
    await act(async () => {
      pointer(object, "pointerdown", 180, 160);
      pointer(window, "pointermove", 240, 210);
      pointer(window, "pointerup", 240, 210);
    });
    const handle = host.querySelector('[aria-label="Resize se"]');
    assert.ok(handle);
    await act(async () => {
      pointer(handle, "pointerdown", 240, 210);
      pointer(window, "pointermove", 300, 260);
      pointer(window, "pointerup", 300, 260);
    });
    await act(async () => root.unmount());
    host.remove();
  });

  it("edits text and exercises the format toolbar", async () => {
    const { host, root } = await mount();
    const object = host.querySelector(".board-object")!;
    await act(async () => {
      object.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    const editor = host.querySelector(".board-editor") as HTMLElement | null;
    assert.ok(editor);
    assert.equal(document.activeElement, editor);
    await act(async () => {
      editor.innerHTML = "Hello";
      editor.dispatchEvent(new InputEvent("input", { bubbles: true }));
      editor.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
    });
    assert.equal(host.querySelector('[aria-label="Bulleted list"]'), null);
    assert.equal(host.querySelector('[aria-label="Numbered list"]'), null);
    const buttons = Array.from(host.querySelectorAll(".board-format-btn"));
    for (const button of buttons.slice(0, 3)) {
      await act(async () => {
        button.dispatchEvent(
          new PointerEvent("pointerdown", { bubbles: true, cancelable: true }),
        );
      });
    }
    await act(async () => root.unmount());
    host.remove();
  });

  it("opens the command palette and context menu", async () => {
    const { host, root } = await mount();
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", metaKey: true }),
      );
    });
    assert.ok(host.querySelector(".board-command"));
    const input = host.querySelector(
      ".board-command-input",
    ) as HTMLInputElement;
    await act(async () => {
      input.value = "sticky";
      input.dispatchEvent(new InputEvent("input", { bubbles: true }));
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    await act(async () => {
      const frame = host.querySelector(".board-frame")!;
      frame.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          clientX: 300,
          clientY: 300,
        }),
      );
    });
    await act(async () => root.unmount());
    host.remove();
  });
});
