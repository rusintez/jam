// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { StudioItemMenu } from "../src/shell/ui/studio/StudioItemMenu";

const board = {
  id: "b1",
  workspaceId: "w1",
  title: "Launch board",
  role: "owner" as const,
  updatedAt: 1,
  createdAt: 1,
  commentCount: 0,
  openCommentCount: 0,
};
const artifact = {
  id: "a1",
  workspaceId: "w1",
  title: "Launch site",
  kind: "site" as const,
  threadId: "t1",
  threadTitle: "Thread",
  projectId: null,
  projectName: null,
  currentVersionId: "v1",
  previewUrl: null,
  createdBy: "u1",
  creatorName: "Ada",
  createdAt: 1,
  updatedAt: 1,
  versionCount: 1,
  commentCount: 0,
  openCommentCount: 0,
};

let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const click = (element: Element) =>
  act(() => {
    element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });

describe("Studio item menu", () => {
  it("lists boards and artifacts and selects a board", async () => {
    const onBoard = vi.fn();
    const onArtifact = vi.fn();
    await act(async () =>
      root.render(
        createElement(StudioItemMenu, {
          boards: [board],
          artifacts: [artifact],
          selection: { kind: "artifact", id: artifact.id },
          onSelectBoard: onBoard,
          onSelectArtifact: onArtifact,
        }),
      ),
    );
    const trigger = document.querySelector<HTMLElement>(
      '[aria-label="Select board or artifact"]',
    );
    assert.ok(trigger);
    assert.match(trigger.textContent ?? "", /Launch site/);
    click(trigger);
    const option = Array.from(
      document.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    ).find(item => item.textContent?.includes("Launch board"));
    assert.ok(option);
    click(option);
    assert.deepEqual(onBoard.mock.calls, [["b1"]]);
    assert.equal(onArtifact.mock.calls.length, 0);
  });
});
