import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";

import { BoardApp } from "../src/board/BoardApp";
import {
  STORAGE_KEY,
  type BoardObject,
  type BoardStateDoc,
} from "../src/board/model";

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
    pointerType: "mouse",
    isPrimary: true,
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

  it("dismisses selection menus on outside pointer, blur, and selection change", async () => {
    const { host, root } = await mount();
    const shape = host.querySelectorAll(".board-object")[1]!;
    await act(async () => {
      pointer(shape, "pointerdown", 300, 150);
      pointer(window, "pointerup", 300, 150);
    });
    const openFont = async () => {
      const font = host.querySelector('button[aria-label="Font size"]')!;
      await act(async () => {
        pointer(font, "pointerdown", 10, 10);
        pointer(font, "pointerup", 10, 10);
      });
      assert.ok(host.querySelector(".board-font-menu"));
    };
    await openFont();
    await act(async () => {
      pointer(document.body, "pointerdown", 500, 500);
      pointer(document.body, "pointerup", 500, 500);
    });
    assert.equal(host.querySelector(".board-font-menu"), null);
    assert.ok(host.querySelector(".board-selection"));
    await openFont();
    await act(async () => {
      window.dispatchEvent(new Event("blur"));
    });
    assert.equal(host.querySelector(".board-font-menu"), null);
    await openFont();
    const note = host.querySelectorAll(".board-object")[2]!;
    await act(async () => {
      pointer(note, "pointerdown", 300, 300);
      pointer(window, "pointerup", 300, 300);
    });
    assert.equal(host.querySelector(".board-font-menu"), null);
    await act(async () => root.unmount());
    host.remove();
  });

  it("clears selection chrome and toolbar for every object kind including icons", async () => {
    const kinds = [
      "section",
      "sticky",
      "rect",
      "ellipse",
      "diamond",
      "text",
      "image",
    ] as const;
    const objects: Record<string, BoardObject> = Object.fromEntries(
      kinds.map(kind => [
        kind,
        {
          id: kind,
          kind,
          text: kind === "image" ? "" : kind,
          color: "shape-white",
          ...(kind === "image"
            ? {
                html: '<img src="/api/assets/kind/icon" data-icon="true" />',
              }
            : {}),
        } as BoardObject,
      ]),
    );
    const snapshot: BoardStateDoc = {
      doc: {
        version: 1,
        title: "Kinds",
        objects,
        sizes: Object.fromEntries(
          kinds.map(kind => [kind, { width: 160, height: 100 }]),
        ),
        order: [...kinds],
        connectors: [],
        groups: [],
      },
      positions: Object.fromEntries(
        kinds.map((kind, index) => [kind, { x: index * 200, y: 100 }]),
      ),
    };
    localStorage.clear();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ doc: snapshot.doc, positions: snapshot.positions }),
    );
    const host = document.createElement("div");
    host.style.width = "900px";
    host.style.height = "700px";
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(React.createElement(BoardApp)));
    for (const kind of kinds) {
      const object = host.querySelector(
        `.board-object[data-kind="${kind}"]`,
      ) as HTMLElement | null;
      assert.ok(object, kind);
      if (kind === "image") {
        assert.ok(host.querySelector(".board-object[data-icon]"));
      }
      await act(async () => {
        pointer(object, "pointerdown", 200, 200);
        pointer(window, "pointerup", 200, 200);
      });
      if (kind === "section") {
        await act(async () => new Promise(resolve => setTimeout(resolve, 5)));
      }
      assert.ok(host.querySelector(".board-selection"), kind);
      await click(host.querySelector('button[aria-label="Delete selection"]'));
      assert.equal(host.querySelector(".board-selection"), null, kind);
      assert.equal(host.querySelector(".board-sel-toolbar"), null, kind);
      assert.equal(
        host.querySelector(`.board-object[data-kind="${kind}"]`),
        null,
        kind,
      );
    }
    await act(async () => root.unmount());
    host.remove();
    localStorage.clear();
  });

  it("dismisses the zoom and view menus on blur and Escape", async () => {
    const { host, root } = await mount();
    const open = async () => {
      await click(
        host.querySelector('button[aria-label="More board actions"]'),
      );
      assert.ok(host.querySelector(".board-view-menu"));
    };
    await open();
    await act(async () => window.dispatchEvent(new Event("blur")));
    assert.equal(host.querySelector(".board-view-menu"), null);
    await open();
    await act(async () =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })),
    );
    assert.equal(host.querySelector(".board-view-menu"), null);
    await click(host.querySelector('button[aria-label="Zoom"]'));
    assert.ok(host.querySelector(".board-zoom-menu"));
    await act(async () => window.dispatchEvent(new Event("blur")));
    assert.equal(host.querySelector(".board-zoom-menu"), null);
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
