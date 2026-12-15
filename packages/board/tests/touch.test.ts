import assert from "node:assert/strict";
import { beforeAll, describe, it } from "vitest";
import { mount } from "@ui-sdk/core/testing";
import { board } from "../src/board/board";
import { STORAGE_KEY } from "../src/board/model";

const markup = `<board>
  <frame><object value="welcome"></object><object value="section"></object></frame>
  <object value="welcome"></object>
  <object value="section"></object>
  <connector value="c-1"></connector>
</board>`;

let trust: (event: Event) => void;

beforeAll(async () => {
  const core = import.meta.resolve("@ui-sdk/core");
  const mod = (await import(
    new URL("./foundation/kernel/trusted.js", core).href
  )) as { trustSent: (events: WeakSet<Event>) => void };
  const events = new WeakSet<Event>();
  mod.trustSent(events);
  trust = event => events.add(event);
});

const touch = (type: string, init: PointerEventInit = {}) => {
  const event = new PointerEvent(type, { bubbles: true, ...init });
  Object.defineProperty(event, "pointerType", { value: "touch" });
  Object.defineProperty(event, "isPrimary", { value: true });
  trust(event);
  return event;
};

describe("trusted touch interaction", () => {
  it("double-taps an object into edit mode and pans from the frame", async () => {
    const app = mount(board, {}, markup);
    const welcome = app.part("object", "welcome")!;
    welcome.dispatchEvent(touch("pointerdown"));
    welcome.dispatchEvent(touch("pointerup"));
    welcome.dispatchEvent(touch("pointerdown"));
    assert.equal(app.state.editing, "welcome");
    welcome.dispatchEvent(touch("pointerup"));
    app.api.clearSelection();
    const frame = app.part("frame")!;
    frame.dispatchEvent(touch("pointerdown"));
    frame.dispatchEvent(touch("pointermove", { clientX: 20, clientY: 20 }));
    frame.dispatchEvent(touch("pointerup"));
    app.unmount();
  });

  it("keeps double-tap state isolated between board instances", async () => {
    const first = mount(board, {}, markup);
    const firstWelcome = first.part("object", "welcome")!;
    firstWelcome.dispatchEvent(touch("pointerdown"));
    firstWelcome.dispatchEvent(touch("pointerup"));
    first.unmount();
    const second = mount(board, {}, markup);
    const secondWelcome = second.part("object", "welcome")!;
    secondWelcome.dispatchEvent(touch("pointerdown"));
    assert.equal(second.state.editing, null);
    secondWelcome.dispatchEvent(touch("pointerup"));
    second.unmount();
  });

  it("drags a section on one tap and edits it on double tap", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        doc: {
          version: 1,
          title: "Sections",
          objects: {
            section: {
              id: "section",
              kind: "section",
              text: "Section",
              color: "shape-white",
            },
          },
          connectors: [],
          sizes: { section: { width: 240, height: 160 } },
          order: ["section"],
        },
        positions: { section: { x: 0, y: 0 } },
      }),
    );
    const app = mount(board, {}, markup);
    const section = app.part("object", "section")!;
    section.dispatchEvent(touch("pointerdown"));
    assert.equal(app.state.editing, null);
    window.dispatchEvent(touch("pointermove", { clientX: 20, clientY: 20 }));
    window.dispatchEvent(touch("pointerup", { clientX: 20, clientY: 20 }));
    assert.equal(app.state.editing, null);
    const before = app.state.viewport;
    section.dispatchEvent(touch("pointerdown"));
    assert.equal(app.state.editing, "section");
    assert.deepEqual(app.state.viewport, before);
    section.dispatchEvent(touch("pointerup"));
    app.unmount();
    localStorage.removeItem(STORAGE_KEY);
  });
});
