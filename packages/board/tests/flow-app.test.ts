import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import { App } from "../src/App";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
document.elementFromPoint = () => null;
Element.prototype.scrollIntoView = () => undefined;

const mount = async () => {
  localStorage.clear();
  const host = document.createElement("div");
  host.style.width = "1000px";
  host.style.height = "700px";
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(App)));
  return { host, root };
};

describe("flow app", () => {
  it("renders controls and node panels", async () => {
    const { host, root } = await mount();
    assert.ok(host.querySelector("[data-flow]"));
    const buttons = Array.from(host.querySelectorAll("button"));
    assert.ok(buttons.length > 3);
    const node = host.querySelector("[data-flow-node], [aria-label*='node']");
    assert.ok(node);
    await act(async () => root.unmount());
    host.remove();
  });
});
