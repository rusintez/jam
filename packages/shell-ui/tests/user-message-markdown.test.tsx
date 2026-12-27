// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, it, vi } from "vitest";
import type { IThreadMessage } from "@uikit/shell-api/contracts";
import { MessageItem } from "../src/shell/ui/thread/MessageItem";

const baseMessage: IThreadMessage = {
  id: "m1",
  threadId: "t1",
  seq: 1,
  authorKind: "user",
  authorId: "u1",
  authorName: "Ada",
  parts: [
    {
      type: "text",
      text: "| # | Item |\n|---|---|\n| A1 | Sign-up |",
    },
  ],
  createdAt: 1,
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("renders user text parts as markdown", async () => {
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(createElement(MessageItem, { message: baseMessage })),
  );
  assert.equal(document.querySelectorAll(".shell-md-table tbody tr").length, 1);
  assert.equal(
    document.querySelector(".shell-md-table td:last-child")?.textContent,
    "Sign-up",
  );
  act(() => root.unmount());
});

it("keeps non-user text parts plain", async () => {
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () =>
    root.render(
      createElement(MessageItem, {
        message: { ...baseMessage, authorKind: "agent" },
      }),
    ),
  );
  assert.equal(document.querySelector(".shell-md-table"), null);
  assert.match(
    document.querySelector(".shell-message-text")?.textContent ?? "",
    /\| A1 \| Sign-up \|/,
  );
  act(() => root.unmount());
});
