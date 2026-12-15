import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it } from "vitest";
import { ViewMenu } from "../src/board/chrome/zoom/view-menu";
import { DocumentStatus } from "../src/board/chrome/status/status";
import type { MenuContext } from "../src/board/chrome/zoom/types";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mount = async (element: React.ReactElement) => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(element));
  return {
    host,
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
};

describe("version history placement", () => {
  it("lives in the zoom menu's More view menu and toggles once", async () => {
    let toggles = 0;
    let closes = 0;
    const props: MenuContext = {
      state: {
        history: { past: 0, future: 0 },
        theme: "light",
      } as MenuContext["state"],
      api: {
        toggleTheme: () => undefined,
        exportJson: () => undefined,
        undo: () => undefined,
        redo: () => undefined,
      } as unknown as MenuContext["api"],
      onCommand: () => undefined,
      onExportPng: () => undefined,
      onExportPdf: () => undefined,
      exporting: false,
      canHistory: true,
      historyOpen: false,
      onToggleHistory: () => {
        toggles += 1;
      },
      fullscreen: false,
      canFullscreen: false,
      onClose: () => {
        closes += 1;
      },
    };
    const view = await mount(<ViewMenu {...props} />);
    const button = [...view.host.querySelectorAll("button")].find(element =>
      element.textContent?.includes("Version history"),
    );
    assert.ok(button);
    await act(async () => {
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    assert.equal(toggles, 1);
    assert.equal(closes, 1);
    await view.unmount();
  });

  it("does not expose the version history icon in the top status bar", async () => {
    const view = await mount(
      <DocumentStatus
        title="Board"
        users={[]}
        user={null}
        signInHref="/login"
        readOnly={false}
        canShare={false}
        commentCount={0}
        commentUnread={0}
        commentsOpen={false}
        canComment={false}
        agentOpen={false}
        canAgent={false}
        onToggleComments={() => undefined}
        onToggleAgent={() => undefined}
        onShare={() => undefined}
        onTitleChange={() => undefined}
      />,
    );
    assert.equal(
      view.host.querySelector('[aria-label="Version history"]'),
      null,
    );
    await view.unmount();
  });
});
