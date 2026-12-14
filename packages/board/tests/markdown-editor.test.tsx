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

const snapshot = () => {
  const fixture = createKitchenSink();
  fixture.doc.objects.sticky = {
    id: "sticky",
    kind: "sticky",
    text: "Title\n\nbody",
    html: "<h1>Title</h1><p>body</p>",
    markdown: "# Title\n\n**body**",
    color: "sticker-yellow",
  };
  return fixture;
};

const mount = async (fixture = snapshot()) => {
  const host = document.createElement("div");
  host.style.width = "1200px";
  host.style.height = "800px";
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<BoardApp initialSnapshot={fixture} />));
  return {
    host,
    root,
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
};

describe("markdown sticky and text editing", () => {
  it("renders markdown headings and code in the canvas", async () => {
    const view = await mount();
    assert.match(view.host.innerHTML, /<h1>Title<\/h1>/);
    assert.match(view.host.innerHTML, /<strong>body<\/strong>/);
    await view.unmount();
  });

  it("edits markdown source and commits rendered output", async () => {
    const view = await mount();
    const sticky = view.host.querySelector(
      '[data-kind="sticky"]',
    ) as HTMLElement;
    await act(async () =>
      sticky.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })),
    );
    const editor = view.host.querySelector(
      "textarea.board-editor--markdown",
    ) as HTMLTextAreaElement;
    assert.ok(editor);
    assert.equal(editor.value, "# Title\n\n**body**");
    await act(async () => {
      editor.focus();
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )!.set!;
      setter.call(editor, "## Changed\n\n- a\n- b");
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.equal(
      view.host.querySelector(".board-markdown-preview h2")?.textContent,
      "Changed",
    );
    await act(async () => editor.blur());
    assert.match(view.host.innerHTML, /<h2>Changed<\/h2>/);
    assert.match(view.host.innerHTML, /<li>a<\/li>/);
    await view.unmount();
  });
});

describe("markdown editing toolbar", () => {
  it("hides rich-text controls and shows markdown controls while editing", async () => {
    const view = await mount();
    const sticky = view.host.querySelector(
      '[data-kind="sticky"]',
    ) as HTMLElement;
    await act(async () =>
      sticky.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })),
    );
    assert.ok(view.host.querySelector('[aria-label="Markdown bold"]'));
    assert.equal(view.host.querySelector('[aria-label="Bold"]'), null);
    assert.equal(
      view.host.querySelector('[aria-label="Add or remove link"]'),
      null,
    );
    await view.unmount();
  });
});

describe("markdown task checkboxes", () => {
  it("clicking a rendered checkbox updates the source", async () => {
    const fixture = createKitchenSink();
    fixture.doc.objects.sticky = {
      id: "sticky",
      kind: "sticky",
      text: "one two",
      markdown: "- [ ] one\n- [ ] two",
      color: "sticker-yellow",
    };
    const view = await mount(fixture);
    const boxes = Array.from(
      view.host.querySelectorAll<HTMLInputElement>(
        '.board-object[data-kind="sticky"] input[type="checkbox"]',
      ),
    );
    assert.equal(boxes.length, 2);
    await act(async () => boxes[0]!.click());
    const updated = Array.from(
      view.host.querySelectorAll<HTMLInputElement>(
        '.board-object[data-kind="sticky"] input[type="checkbox"]',
      ),
    );
    assert.equal(updated[0]?.checked, true);
    assert.equal(updated[1]?.checked, false);
    await act(async () =>
      (
        view.host.querySelector('[data-kind="sticky"]') as HTMLElement
      ).dispatchEvent(new MouseEvent("dblclick", { bubbles: true })),
    );
    const editor = view.host.querySelector(
      "textarea.board-editor--markdown",
    ) as HTMLTextAreaElement;
    assert.match(editor.value, /- \[x\] one/);
    await view.unmount();
  });
});
