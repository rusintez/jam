// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, it } from "vitest";
import type {
  IThreadSummary,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import { ThemeProvider } from "../src/shell/ui/theme";
import { WorkspaceSetupProvider } from "../src/shell/ui/setup/WorkspaceSetupProvider";
import { CommandPalette } from "../src/shell/ui/command-palette/CommandPalette";
import type { PaletteState } from "../src/shell/ui/command-palette/types";
import type { IShellTransport } from "../src/shell/transport/types";

const principal: IWorkspaceSummary = {
  id: "ws-own",
  accountId: "acc-own",
  name: "My Account",
  slug: "mine",
  role: "principal",
};

const member: IWorkspaceSummary = {
  id: "ws-shared",
  accountId: "acc-shared",
  name: "Northwind Labs",
  slug: "northwind",
  role: "member",
};

const thread = (
  id: string,
  workspaceId: string,
  title: string,
  lastSummary: string,
): IThreadSummary => ({
  id,
  workspaceId,
  projectId: null,
  kind: "thread",
  title,
  readOnly: false,
  createdBy: "u-1",
  lastMessageAt: 2,
  lastSummary,
  lastAuthorName: null,
  collaborators: [],
  createdAt: 1,
});

const ownThread = thread("t-own", "ws-own", "Misc notes", "old 323 notes");
const sharedThread = thread(
  "t-shared",
  "ws-shared",
  "Linear ABC-323 fix",
  "shared ticket",
);

const homeFor = (
  workspace: IWorkspaceSummary,
  role: "principal" | "member",
  threads: IThreadSummary[],
): IWorkspaceHome => ({
  workspace: {
    id: workspace.id,
    accountId: workspace.accountId,
    name: workspace.name,
    slug: workspace.slug,
  },
  role,
  projects: [],
  threads,
  inbox: [],
  sandboxes: [],
});

const ownHome = homeFor(principal, "principal", [ownThread]);
const memberHome = homeFor(member, "member", [sharedThread]);

const transport = {
  listWorkspace: async (workspaceId: string) =>
    workspaceId === member.id ? memberHome : ownHome,
} as unknown as IShellTransport;

const state = {
  me: {
    user: {
      id: "u-1",
      email: "avery@acme.test",
      name: "Avery Quinn",
    },
    account: { id: "acc-own", name: "My Account", plan: "team" },
    isPrincipal: true,
    workspaces: [principal, member],
    capabilities: {
      principal: true,
      cos: false,
      library: false,
      manageWorkspace: true,
      createThread: true,
      inviteToThread: true,
      linkResources: true,
    },
  },
  home: ownHome,
  activeAccountId: principal.id,
  activeNav: "inbox",
  activeThreadId: null,
  snapshot: null,
} as unknown as PaletteState;

const api = new Proxy(
  {},
  {
    get: () => () => undefined,
  },
) as unknown as Parameters<typeof CommandPalette>[0]["api"];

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
  Element.prototype.scrollIntoView = () => undefined;
  class FakeResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver =
    FakeResizeObserver as unknown as typeof ResizeObserver;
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

const providerProps = {
  state,
  api,
  transport,
  // React 19 createElement requires required children in props even with a third arg.
} as ComponentProps<typeof WorkspaceSetupProvider>;

const renderPalette = async () => {
  act(() => {
    root.render(
      createElement(
        MemoryRouter,
        null,
        createElement(
          ThemeProvider,
          null,
          createElement(
            WorkspaceSetupProvider,
            providerProps,
            createElement(CommandPalette, {
              state,
              api,
              transport,
              onSignOut: async () => undefined,
            }),
          ),
        ),
      ),
    );
  });
  act(() => {
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "k",
        ctrlKey: true,
        bubbles: true,
      }),
    );
  });
  await flush();
  await flush();
};

const enterSearch = async (value: string) => {
  const input = document.querySelector<HTMLInputElement>("[cmdk-input]");
  assert.ok(input);
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  assert.ok(setter);
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await flush();
};

const visibleItems = () =>
  [...document.querySelectorAll("[cmdk-item]")].filter(
    item => item.getAttribute("aria-disabled") !== "true",
  );

describe("command palette results", () => {
  it("switches only principal accounts and searches shared threads", async () => {
    await renderPalette();
    const text = document.body.textContent ?? "";
    assert.ok(text.includes("Switch to account: My Account"));
    assert.ok(!text.includes("Switch to account: Northwind Labs"));
    assert.ok(text.includes("Open shared thread: Linear ABC-323 fix"));
  });

  it("ranks a title match above a thread summary match", async () => {
    await renderPalette();
    await enterSearch("323");
    const items = visibleItems();
    assert.ok(items.length >= 2);
    assert.ok(
      items[0]?.textContent?.includes("Linear ABC-323 fix"),
      `first item was ${items[0]?.textContent}`,
    );
    const ownIndex = items.findIndex(item =>
      item.textContent?.includes("Misc notes"),
    );
    assert.ok(ownIndex > 0);
    assert.equal(items[0]?.getAttribute("aria-selected"), "true");
  });
});
