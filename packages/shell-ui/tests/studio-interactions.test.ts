// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import type {
  IArtifactComment,
  IArtifactDetail,
} from "@uikit/shell-api/contracts";
import { createHttpTransport } from "../src/shell/transport/http";
import { ArtifactStudio } from "../src/shell/ui/studio/ArtifactStudio";
import { useArtifactDetail } from "../src/shell/ui/studio/useStudioData";

const origin = "https://preview.test";
const comment: IArtifactComment = {
  id: "one",
  artifactId: "a",
  versionId: "v",
  threadId: "t",
  parentId: null,
  authorUserId: "user",
  authorName: "Ada",
  createdAt: 1,
  updatedAt: 1,
  status: "open",
  body: "First comment",
  anchor: { x: 20, y: 30, space: "document" },
};
const detail: IArtifactDetail = {
  artifact: {
    id: "a",
    currentVersionId: "v",
    threadId: "t",
    title: "Site",
    kind: "site",
    threadTitle: "Thread",
    workspaceId: "w",
    projectId: null,
    projectName: null,
    previewUrl: origin,
    createdAt: 1,
    updatedAt: 1,
    createdBy: "user",
    creatorName: "Ada",
    versionCount: 1,
    commentCount: 3,
    openCommentCount: 3,
  },
  versions: [],
  comments: [
    comment,
    {
      ...comment,
      id: "two",
      body: "Second comment",
      status: "open",
      anchor: { x: 80, y: 70 },
    },
    { ...comment, id: "reply", parentId: "one", body: "A reply" },
  ],
};

const find = (selector: string) => {
  const node = document.querySelector<HTMLElement>(selector);
  assert.ok(node, selector);
  return node;
};
const click = (selector: string) => act(() => find(selector).click());
const escape = () =>
  act(() => {
    (document.activeElement ?? document).dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
  });
const message = (
  from: string,
  data: unknown,
  source = document.querySelector("iframe")?.contentWindow,
) =>
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", { source, origin: from, data }),
    );
  });
const pin = ".shell-studio-pin";
const secondPin = pin + '[title="Second comment"]';
const bubble = ".shell-studio-comment-float";
const modal = "[role=dialog]";
const dismiss = "shell-preview:dismiss-comments";
let root: Root;

const transport = createHttpTransport();

function StudioFixture() {
  const state = useArtifactDetail(transport, "a", 0);
  if (!state.detail) return null;
  return createElement(ArtifactStudio, {
    detail: state.detail,
    artifacts: [state.detail.artifact],
    boards: [],
    onSelectArtifact: () => {},
    onSelectBoard: () => {},
    onClose: () => {},
    transport,
    agentRun: null,
    meId: "user",
    principal: true,
    onChanged: state.refresh,
  });
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  HTMLElement.prototype.scrollIntoView = vi.fn();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  vi.spyOn(transport, "getArtifact")
    .mockResolvedValueOnce(detail)
    .mockImplementation(() => new Promise(() => {}));
  await act(async () =>
    root.render(createElement(MemoryRouter, {}, createElement(StudioFixture))),
  );
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Studio canvas comments", () => {
  it("selects only root pins, switches directly and clears selection on dismissal", () => {
    assert.equal(document.querySelectorAll(pin).length, 2);
    click(pin);
    click(pin);
    click(".shell-studio-comment-body");
    assert.match(find(bubble).textContent, /First comment/);
    click(secondPin);
    assert.match(find(bubble).textContent, /Second comment/);
    click('[aria-label="Close comment"]');
    assert.equal(document.querySelector(bubble), null);
    assert.equal(document.querySelector(pin + '[aria-pressed="true"]'), null);
    click(pin);
    escape();
    assert.equal(document.querySelector(bubble), null);
  });

  it("accepts dismissal only from the preview frame and origin, even with a reply open", () => {
    click(pin);
    click(".shell-studio-comment-reply-link");
    assert.equal(find(modal).getAttribute("aria-label"), "Comment thread");
    assert.doesNotMatch(find(modal).textContent, /Second comment/);
    message("https://other.test", dismiss);
    message(origin, dismiss, window);
    find("textarea");
    message(origin, dismiss);
    assert.equal(document.querySelector(modal), null);
    assert.equal(document.querySelector(pin + '[aria-pressed="true"]'), null);
  });
});

const press = (target: HTMLElement) =>
  act(() => {
    target.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  });

const scrollPreview = (scrollY: number) =>
  message(origin, {
    type: "shell-preview:metrics",
    viewportHeight: 500,
    viewportWidth: 360,
    scrollHeight: 1000,
    scrollWidth: 360,
    scrollX: 0,
    scrollY,
    topInset: 72,
  });

const changeStatus = (action: "Resolve" | "Reopen") =>
  act(async () => find(`[aria-label="${action} comment"]`).click());

describe("Studio comment resolution", () => {
  it("removes the card and pin, keeps replies together and allows reopening from All comments", async () => {
    const update = vi
      .spyOn(transport, "updateArtifactComment")
      .mockResolvedValueOnce({ ...comment, status: "resolved" })
      .mockResolvedValueOnce(comment);
    click(pin);
    await changeStatus("Resolve");
    assert.deepEqual(update.mock.calls[0], [
      "a",
      "one",
      { status: "resolved" },
    ]);
    assert.equal(document.querySelector(bubble), null);
    assert.equal(document.querySelector(".shell-studio-dismiss"), null);
    assert.equal(document.querySelectorAll(pin).length, 1);
    find(secondPin);
    click('[aria-label="Comment actions"]');
    click("[role=menuitem]");
    assert.match(find(modal).textContent, /First comment/);
    click(".shell-studio-comment-replies");
    assert.match(find(modal).textContent, /A reply/);
    await changeStatus("Reopen");
    assert.deepEqual(update.mock.calls[1], ["a", "one", { status: "open" }]);
    assert.equal(document.querySelectorAll(pin).length, 2);
    assert.equal(find(modal).getAttribute("aria-label"), "All comments");
  });

  it("closes the focused thread when resolved and keeps it open on failure", async () => {
    vi.spyOn(transport, "updateArtifactComment")
      .mockRejectedValueOnce(new Error("Update failed"))
      .mockResolvedValueOnce({ ...comment, status: "resolved" });
    click(pin);
    click(".shell-studio-comment-replies");
    await changeStatus("Resolve");
    assert.match(find(modal).textContent, /Update failed/);
    assert.equal(document.querySelectorAll(pin).length, 2);
    await changeStatus("Resolve");
    assert.equal(document.querySelector(modal), null);
    assert.equal(document.querySelectorAll(pin).length, 1);
  });
});

describe("Studio comment visibility", () => {
  it("closes the thread from outside Studio and leaves inside interactions alone", () => {
    click(pin);
    click(".shell-studio-comment-reply-link");
    press(find("textarea"));
    click(".shell-studio-comments-modal-head");
    find("textarea");
    press(document.body);
    assert.equal(document.querySelector(modal), null);
    assert.equal(document.querySelector(pin + '[aria-pressed="true"]'), null);
    click(pin);
    click('[aria-label="Preview device: Desktop"]');
    click('[aria-label="Mobile"]');
    assert.equal(document.querySelector(bubble), null);
    assert.equal(find(".shell-studio-stage").dataset.device, "mobile");
  });

  it("hides the selected pin and card together as content goes behind a sticky header", () => {
    scrollPreview(100);
    click(pin);
    find(bubble);
    scrollPreview(232);
    assert.equal(document.querySelector(bubble), null);
    assert.equal(document.querySelectorAll(pin).length, 1);
    find(secondPin);
    scrollPreview(100);
    assert.equal(document.querySelectorAll(pin).length, 2);
    find(bubble);
  });
});

describe("Studio comment editors", () => {
  it("keeps unfinished replies per thread until explicit cancellation", () => {
    click(pin);
    click(".shell-studio-comment-reply-link");
    const input = find("textarea");
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    assert.ok(setValue);
    act(() => {
      setValue.call(input, "Still editing");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    message(origin, dismiss);
    click(secondPin);
    click(".shell-studio-comment-reply-link");
    assert.equal(document.querySelector("textarea")?.value, "");
    message(origin, dismiss);
    click(pin);
    click(".shell-studio-comment-reply-link");
    assert.equal(document.querySelector("textarea")?.value, "Still editing");
    escape();
    assert.equal(document.querySelector("textarea"), null);
    find(modal);
    click(".shell-studio-comment-reply-link");
    assert.equal(document.querySelector("textarea")?.value, "");
  });

  it("uses a fallback for unbridged previews and cancels placement on a pin click", () => {
    click('[aria-label="Comment actions"]');
    click('[aria-label="Add comment"]');
    find(".shell-studio-comment-layer");
    click(pin);
    assert.equal(document.querySelector(".shell-studio-comment-layer"), null);
    click(".shell-studio-dismiss");
    assert.equal(document.querySelector(bubble), null);
    click('[aria-label="Comment actions"]');
    click("[role=menuitem]");
    assert.equal(find(modal).getAttribute("aria-label"), "All comments");
    click(".shell-studio-stage-wrap");
    assert.equal(document.querySelector(modal), null);
  });
});
