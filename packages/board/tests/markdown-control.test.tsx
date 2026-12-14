import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, vi } from "vitest";
import { MarkdownControl } from "../src/board/selection/markdown-control";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe("markdown toolbar control", () => {
  it("toggles active state and invokes the handler", async () => {
    const onToggle = vi.fn();
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () =>
      root.render(<MarkdownControl active={false} onToggle={onToggle} />),
    );
    const button = host.querySelector("button")!;
    assert.equal(button.getAttribute("aria-pressed"), "false");
    assert.match(button.getAttribute("title") ?? "", /Edit as Markdown/);
    await act(async () =>
      button.dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );
    assert.equal(onToggle.mock.calls.length, 1);
    await act(async () =>
      root.render(<MarkdownControl active onToggle={onToggle} />),
    );
    assert.equal(button.getAttribute("aria-pressed"), "true");
    assert.match(button.getAttribute("title") ?? "", /rich text/);
    await act(async () => root.unmount());
    host.remove();
  });
});
