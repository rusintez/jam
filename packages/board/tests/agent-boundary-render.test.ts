import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, vi } from "vitest";
import { AgentErrorBoundary } from "../src/board/agent-boundary";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function Boom(): React.ReactElement {
  throw new Error("boom");
}

describe("agent error boundary render", () => {
  it("shows the fallback when a child throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        React.createElement(
          AgentErrorBoundary,
          null,
          React.createElement(Boom),
        ),
      );
    });
    assert.match(host.textContent ?? "", /unexpected error/);
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });
});
