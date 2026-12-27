// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import type {
  IThreadSummary,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import { SidebarProvider } from "../src/components/ui/sidebar";
import { SidebarKeyboardProvider } from "../src/shell/ui/sidebar/SidebarKeyboard";
import { SharedWithYou } from "../src/shell/ui/sidebar/SharedWithYou";
import type { IShellTransport } from "../src/shell/transport/types";

const workspace: IWorkspaceSummary = {
  id: "ws-northwind",
  accountId: "acc-northwind",
  name: "Northwind Labs",
  slug: "northwind",
  role: "member",
};

const sharedThread: IThreadSummary = {
  id: "t-shared",
  workspaceId: "ws-northwind",
  projectId: null,
  kind: "thread",
  title: "Q3 planning shared",
  readOnly: false,
  createdBy: "u-maya",
  lastMessageAt: 1,
  lastSummary: null,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
};

const memberHome: IWorkspaceHome = {
  workspace: {
    id: workspace.id,
    accountId: workspace.accountId,
    name: workspace.name,
    slug: workspace.slug,
  },
  role: "member",
  projects: [],
  threads: [sharedThread],
  inbox: [],
  sandboxes: [],
};

const transport = {
  listWorkspace: async () => memberHome,
} as unknown as IShellTransport;

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const renderShared = (activeHome: IWorkspaceHome | null = null) => {
  const onOpenThread = vi.fn();
  act(() => {
    root.render(
      createElement(
        SidebarProvider,
        null,
        createElement(
          SidebarKeyboardProvider,
          { routeKey: "nav:inbox" },
          createElement(SharedWithYou, {
            accounts: [workspace],
            activeHome,
            activeThreadId: null,
            transport,
            onOpenThread,
          }),
        ),
      ),
    );
  });
  return onOpenThread;
};

const findButton = (label: string) =>
  [...container.querySelectorAll("button")].find(button =>
    button.textContent?.includes(label),
  );

describe("SharedWithYou sidebar group", () => {
  it("renders nothing without member workspaces", () => {
    act(() => {
      root.render(
        createElement(
          SidebarProvider,
          null,
          createElement(
            SidebarKeyboardProvider,
            { routeKey: "nav:inbox" },
            createElement(SharedWithYou, {
              accounts: [{ ...workspace, role: "principal" }],
              activeHome: null,
              activeThreadId: null,
              transport,
              onOpenThread: () => undefined,
            }),
          ),
        ),
      );
    });
    assert.equal(container.textContent, "");
  });

  it("loads shared threads, expands on click, and opens the thread", async () => {
    const onOpenThread = renderShared();
    await flush();
    assert.ok(findButton("Northwind Labs"));
    const row = findButton("Northwind Labs")!;
    assert.equal(row.getAttribute("aria-expanded"), "false");
    act(() => row.click());
    await flush();
    assert.equal(row.getAttribute("aria-expanded"), "true");
    const thread = findButton("Q3 planning shared");
    assert.ok(thread);
    act(() => thread.click());
    assert.deepEqual(onOpenThread.mock.calls[0], ["ws-northwind", "t-shared"]);
  });

  it("auto-expands the active member workspace", async () => {
    renderShared(memberHome);
    await flush();
    const row = findButton("Northwind Labs")!;
    assert.equal(row.getAttribute("aria-expanded"), "true");
    assert.ok(findButton("Q3 planning shared"));
  });
});
