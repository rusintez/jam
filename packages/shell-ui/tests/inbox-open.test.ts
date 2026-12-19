// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { it, vi } from "vitest";
import type { IWorkspaceHome } from "@uikit/shell-api/contracts";
import { createShellActions } from "../src/shell/actions";
import {
  unreadInboxCount,
  preserveInboxReads,
} from "../src/shell/engine/inbox";
import { threadSidebarStatus } from "../src/shell/engine/threads";
import type { IShellState } from "../src/shell/model/types";
import { InboxView } from "../src/shell/ui/InboxView";

const home = (lastMessageAt = 100): IWorkspaceHome => ({
  workspace: { id: "w", accountId: "a", name: "Team", slug: "team" },
  role: "member",
  cosThreadId: null,
  projects: [],
  sandboxes: [],
  inbox: [
    {
      threadId: "t",
      workspaceId: "w",
      threadTitle: "Updates",
      lastMessageAt,
      lastSummary: "Weekly summary",
      lastAuthorName: "Breezy",
      readOnly: true,
    },
  ],
  inboxReadThrough: {},
  threads: [
    {
      id: "t",
      workspaceId: "w",
      projectId: null,
      kind: "thread",
      title: "Updates",
      createdAt: 1,
      createdBy: "owner",
      collaborators: [],
      lastMessageAt,
      lastAuthorName: "Breezy",
      lastSummary: "Weekly summary",
      readOnly: true,
    },
  ],
});

it("clears the count and highlight on click before any snapshot or read response", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const node = document.createElement("div");
  const root = createRoot(node);
  let state = { home: home() } as IShellState;
  const api = createShellActions(
    () => state,
    patch => {
      state = { ...state, ...patch };
    },
  );
  const transport = { markInboxRead: vi.fn(() => new Promise<void>(() => {})) };
  const render = () =>
    act(() => root.render(createElement(InboxView, { state, api, transport })));
  const row = () => node.querySelector<HTMLButtonElement>(".shell-inbox-row")!;
  try {
    render();
    assert.equal(row().dataset.unread, "true");
    assert.equal(unreadInboxCount(state.home), 1);
    act(() => row().click());
    assert.equal(state.activeThreadId, "t");
    assert.equal(state.snapshot, null);
    assert.equal(unreadInboxCount(state.home), 0);
    assert.equal(
      threadSidebarStatus(state.home, state.home!.threads[0]!),
      null,
    );
    assert.deepEqual(transport.markInboxRead.mock.calls, [["t", 100]]);
    api.setHome(home());
    api.selectNav("inbox");
    render();
    assert.equal(row().dataset.unread, "false");
    act(() => row().click());
    assert.equal(transport.markInboxRead.mock.calls.length, 1);
    api.setHome(home(101));
    render();
    assert.equal(row().dataset.unread, "true");
    assert.equal(unreadInboxCount(state.home), 1);
    assert.equal(
      threadSidebarStatus(state.home, state.home!.threads[0]!),
      "unread",
    );
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("keeps a higher server read timestamp and never transfers reads between workspaces", () => {
  const previous = { ...home(), inboxReadThrough: { t: 100 } };
  const server = { ...home(105), inboxReadThrough: { t: 105 } };
  assert.equal(preserveInboxReads(previous, server).inboxReadThrough?.t, 105);
  const other = {
    ...home(),
    workspace: { ...home().workspace, id: "another" },
  };
  assert.equal(preserveInboxReads(previous, other), other);
});
