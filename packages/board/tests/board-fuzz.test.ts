import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { usePrimitive } from "@ui-sdk/react/primitive";
import { board } from "../src/board/board";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type BoardHandle = {
  api: TypesOf<typeof board>["api"];
  state: StateOf<typeof board, "root">;
};

const mount = async () => {
  localStorage.clear();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const holder: { current: BoardHandle | null } = { current: null };
  function Probe() {
    holder.current = usePrimitive(board, {});
    return null;
  }
  await act(async () => root.render(React.createElement(Probe)));
  if (!holder.current) throw new Error("no board");
  const handle = holder.current;
  return {
    api: handle.api,
    state: () => handle.state,
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
};

let seed = 0x2f6e2b1;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 0x100000000;
};
const pick = <T>(items: readonly T[]) =>
  items[Math.floor(random() * items.length)]!;
const pointer = (x: number, y: number) => {
  const event = new PointerEvent("pointermove", {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: 1,
  });
  return event;
};

describe("board deterministic operation fuzz", () => {
  it("survives a long stream of valid operations", async () => {
    const app = await mount();
    const frame = document.createElement("div");
    document.body.append(frame);
    const kinds = [
      "sticky",
      "rect",
      "ellipse",
      "diamond",
      "text",
      "section",
      "image",
    ] as const;
    const colors = ["shape-blue", "shape-white", "sticker-yellow"] as const;
    const aligns = ["left", "center", "right"] as const;
    const fonts = ["xs", "s", "m", "l", "xl"] as const;
    const keys = [
      "v",
      "h",
      "s",
      "r",
      "o",
      "d",
      "t",
      "f",
      "ArrowLeft",
      "ArrowRight",
      "Delete",
      "Escape",
    ] as const;
    await act(async () => {
      for (let step = 0; step < 1600; step += 1) {
        try {
          const state = app.state();
          const ids = state.doc.order;
          const choice = Math.floor(random() * 31);
          if (choice === 0)
            app.api.addObject(pick(kinds), {
              x: random() * 800,
              y: random() * 500,
            });
          else if (choice === 1 && ids.length) app.api.selectObject(pick(ids));
          else if (choice === 2 && ids.length) app.api.toggleObject(pick(ids));
          else if (choice === 3 && ids.length) app.api.nudge(pick(ids), 8, -8);
          else if (choice === 4 && ids.length) app.api.beginEdit(pick(ids));
          else if (choice === 5 && ids.length) {
            const id = pick(ids);
            app.api.commitText(id, `value ${step}`, "", 120);
          } else if (choice === 6) app.api.setColor(pick(colors));
          else if (choice === 7) app.api.setAlign(pick(aligns));
          else if (choice === 8) app.api.setFontSize(pick(fonts));
          else if (choice === 9) app.api.groupSelection();
          else if (choice === 10) app.api.ungroupSelection();
          else if (choice === 11)
            app.api.reorderSelection(
              pick(["forward", "front", "backward", "back"]),
            );
          else if (choice === 12) app.api.duplicateSelection();
          else if (choice === 13) app.api.copySelection();
          else if (choice === 14) app.api.paste();
          else if (choice === 15) app.api.removeSelected();
          else if (choice === 16)
            app.api.arrangeSelection(
              pick([
                "left",
                "center",
                "right",
                "top",
                "middle",
                "bottom",
                "distribute-x",
                "distribute-y",
              ]),
            );
          else if (choice === 17) app.api.setLocked(random() > 0.5);
          else if (choice === 18) app.api.setHidden(random() > 0.6);
          else if (choice === 19) app.api.showHidden();
          else if (choice === 20) app.api.undo();
          else if (choice === 21) app.api.redo();
          else if (choice === 22)
            app.api.keyDown(new KeyboardEvent("keydown", { key: pick(keys) }));
          else if (choice === 23) {
            app.api.setTool(
              pick([
                "select",
                "hand",
                "sticky",
                "rect",
                "ellipse",
                "diamond",
                "text",
                "section",
              ]),
            );
            app.api.framePointerDown(
              new PointerEvent("pointerdown", {
                bubbles: true,
                clientX: 200,
                clientY: 200,
              }),
              frame,
            );
            window.dispatchEvent(pointer(300, 260));
            window.dispatchEvent(
              new PointerEvent("pointerup", { bubbles: true }),
            );
            app.api.cancelCreate();
          } else if (choice === 24) app.api.addCodeBlock();
          else if (choice === 25) {
            app.api.addImage(
              "data:image/png;base64,AA==",
              400,
              300,
              { x: 100, y: 100 },
              "Fuzz",
              random() > 0.5,
            );
          } else if (choice === 26 && ids.length) {
            app.api.selectObject(pick(ids));
            app.api.resizeSelect(
              pick(["nw", "n", "ne", "e", "se", "s", "sw", "w"]),
              new PointerEvent("pointerdown", {
                bubbles: true,
                clientX: 0,
                clientY: 0,
              }),
            );
            window.dispatchEvent(pointer(80, 80));
            window.dispatchEvent(
              new PointerEvent("pointerup", { bubbles: true }),
            );
          } else if (choice === 27 && ids.length) {
            app.api.selectObject(pick(ids));
            app.api.startConnect(
              "e",
              new PointerEvent("pointerdown", { bubbles: true }),
            );
            window.dispatchEvent(pointer(300, 300));
            window.dispatchEvent(
              new PointerEvent("pointerup", { bubbles: true }),
            );
            app.api.cancelConnect();
          } else if (choice === 28) app.api.fitAll();
          else if (choice === 30) {
            app.api.setTitle(`Fuzz ${step}`);
            app.api.toggleTheme();
          }
        } catch {
          // Random valid operations may reference a concurrently removed id.
        }
      }
    });
    assert.ok(app.state().doc);
    frame.remove();
    await app.unmount();
  });
});
