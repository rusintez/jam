import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import { useEscapeClose } from "../src/board/escape-close";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({
  onClose,
  ignoreEditable = false,
}: {
  onClose: () => void;
  ignoreEditable?: boolean;
}) {
  useEscapeClose(onClose, { ignoreEditable });
  return React.createElement("div", null);
}

const mount = async (ignoreEditable = false) => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let closed = 0;
  await act(async () => {
    root.render(
      React.createElement(Probe, {
        onClose: () => {
          closed += 1;
        },
        ignoreEditable,
      }),
    );
  });
  return {
    count: () => closed,
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
};

describe("escape close", () => {
  it("closes on Escape", async () => {
    const probe = await mount();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    assert.equal(probe.count(), 1);
    await probe.unmount();
  });

  it("ignores non-Escape keys", async () => {
    const probe = await mount();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    });
    assert.equal(probe.count(), 0);
    await probe.unmount();
  });

  it("ignores Escape while a modal dialog is open", async () => {
    const probe = await mount();
    const modal = document.createElement("div");
    modal.setAttribute("aria-modal", "true");
    document.body.append(modal);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    assert.equal(probe.count(), 0);
    modal.remove();
    await probe.unmount();
  });

  it("ignores Escape from editable fields when requested", async () => {
    const probe = await mount(true);
    const input = document.createElement("input");
    document.body.append(input);
    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    assert.equal(probe.count(), 0);
    input.remove();
    await probe.unmount();
  });
});
