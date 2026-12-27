// @vitest-environment jsdom
import assert from "node:assert/strict";
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import {
  SidebarKeyboardProvider,
  sidebarRouteRowKey,
  sidebarRowKeys,
  useSidebarKeyboardContext,
  type ISidebarRowKind,
} from "../src/shell/ui/sidebar/SidebarKeyboard";

const press = (element: Element, key: string, init: KeyboardEventInit = {}) => {
  act(() => {
    element.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
  });
};

function Row({
  rowKey,
  kind,
  parent,
  label,
}: {
  rowKey: string;
  kind: ISidebarRowKind;
  parent?: string;
  label: string;
}) {
  const keyboard = useSidebarKeyboardContext();
  return createElement(
    "button",
    keyboard.rowProps(rowKey, kind, parent),
    label,
  );
}

function MenuRow({
  rowKey,
  kind,
  parent,
  label,
}: {
  rowKey: string;
  kind: "project" | "thread";
  parent?: string;
  label: string;
}) {
  const keyboard = useSidebarKeyboardContext();
  return createElement(
    "div",
    { "data-sidebar-row-wrap": "" },
    createElement("button", keyboard.rowProps(rowKey, kind, parent), label),
    createElement(
      "button",
      {
        "data-sidebar-row-menu": "",
        "data-testid": `menu-${rowKey}`,
        tabIndex: keyboard.menuTabIndex(rowKey),
      },
      "Menu",
    ),
  );
}

function Harness() {
  const keyboard = useSidebarKeyboardContext();
  const open = keyboard.isProjectOpen("p1");
  return createElement(
    "div",
    null,
    createElement(Row, {
      rowKey: sidebarRowKeys.account,
      kind: "account",
      label: "Account menu",
    }),
    createElement(Row, {
      rowKey: sidebarRowKeys.nav("inbox"),
      kind: "nav",
      label: "Inbox",
    }),
    createElement(MenuRow, {
      rowKey: sidebarRowKeys.project("p1"),
      kind: "project",
      label: "Launch",
    }),
    open
      ? createElement(
          "div",
          null,
          createElement(MenuRow, {
            rowKey: sidebarRowKeys.thread("t1"),
            kind: "thread",
            parent: sidebarRowKeys.project("p1"),
            label: "Roadmap",
          }),
          createElement(MenuRow, {
            rowKey: sidebarRowKeys.thread("t2"),
            kind: "thread",
            parent: sidebarRowKeys.project("p1"),
            label: "Checklist",
          }),
        )
      : null,
    createElement(Row, {
      rowKey: sidebarRowKeys.profile,
      kind: "profile",
      label: "Profile",
    }),
  );
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const renderHarness = () => {
  act(() => {
    root.render(
      createElement(
        SidebarKeyboardProvider,
        { routeKey: sidebarRowKeys.nav("inbox") },
        createElement(Harness),
      ),
    );
  });
  const buttons = [...container.querySelectorAll("button")];
  const inbox = buttons.find(button => button.textContent === "Inbox");
  assert.ok(inbox);
  return inbox;
};

describe("sidebar keyboard route keys", () => {
  it("maps shell routes to the visible active row", () => {
    assert.equal(
      sidebarRouteRowKey({ activeNav: "inbox", activeThreadId: null }),
      "nav:inbox",
    );
    assert.equal(
      sidebarRouteRowKey({
        activeNav: "thread-settings",
        activeThreadId: "t1",
      }),
      "thread:t1",
    );
    assert.equal(
      sidebarRouteRowKey({ activeNav: "settings", activeThreadId: null }),
      "nav:inbox",
    );
  });
});

describe("sidebar keyboard navigation", () => {
  it("moves with arrows, Home/End, and typeahead", () => {
    const inbox = renderHarness();
    assert.equal(container.querySelectorAll("button")[1], inbox);
    assert.equal(inbox.getAttribute("tabindex"), "0");
    inbox.focus();
    press(inbox, "ArrowDown");
    assert.equal(document.activeElement?.textContent, "Launch");
    press(document.activeElement!, "End");
    assert.equal(document.activeElement?.textContent, "Profile");
    press(document.activeElement!, "Home");
    assert.equal(document.activeElement?.textContent, "Account menu");
    press(document.activeElement!, "l");
    assert.equal(document.activeElement?.textContent, "Launch");
  });

  it("expands and collapses project branches with arrow keys", () => {
    const inbox = renderHarness();
    inbox.focus();
    press(inbox, "ArrowDown");
    const project = document.activeElement as HTMLButtonElement;
    assert.equal(project.textContent, "Launch");
    press(project, "ArrowLeft");
    assert.equal(project.getAttribute("aria-expanded"), "false");
    assert.equal(container.querySelectorAll("button").length, 5);
    press(project, "ArrowRight");
    assert.equal(project.getAttribute("aria-expanded"), "true");
    press(project, "ArrowRight");
    assert.equal(document.activeElement?.textContent, "Roadmap");
    press(document.activeElement!, "ArrowDown");
    assert.equal(document.activeElement?.textContent, "Checklist");
    press(document.activeElement!, "ArrowLeft");
    assert.equal(document.activeElement?.textContent, "Launch");
  });
});

describe("sidebar row details", () => {
  it("opens row details with shift+F10 and arrow-right", () => {
    renderHarness();
    const project = [...container.querySelectorAll("button")].find(
      button => button.textContent === "Launch",
    );
    assert.ok(project);
    const projectMenu = container.querySelector(
      '[data-testid="menu-project:p1"]',
    );
    assert.ok(projectMenu);
    const onProjectMenu = vi.fn();
    projectMenu.addEventListener("click", onProjectMenu);
    project.focus();
    press(project, "F10", { shiftKey: true });
    assert.equal(document.activeElement, projectMenu);
    assert.equal(onProjectMenu.mock.calls.length, 1);
    project.focus();
    press(project, "ArrowRight");
    const roadmap = document.activeElement as HTMLButtonElement;
    assert.equal(roadmap.textContent, "Roadmap");
    const threadMenu = container.querySelector(
      '[data-testid="menu-thread:t1"]',
    );
    assert.ok(threadMenu);
    const onThreadMenu = vi.fn();
    threadMenu.addEventListener("click", onThreadMenu);
    press(roadmap, "ArrowRight");
    assert.equal(document.activeElement, threadMenu);
    assert.equal(onThreadMenu.mock.calls.length, 1);
  });
});

function SharedHarness() {
  const [open, setOpen] = useState(true);
  return createElement(
    "div",
    null,
    createElement(
      "button",
      {
        "data-sidebar-row": "shared:ws-northwind",
        "data-sidebar-kind": "shared",
        "aria-expanded": open,
        tabIndex: 0,
        onClick: () => setOpen(value => !value),
      },
      "Northwind",
    ),
    open
      ? createElement(
          "button",
          {
            "data-sidebar-row": "thread:t-shared",
            "data-sidebar-kind": "thread",
            "data-sidebar-parent": "shared:ws-northwind",
            tabIndex: -1,
          },
          "Q3 planning",
        )
      : null,
  );
}

const renderShared = () => {
  act(() => {
    root.render(
      createElement(
        SidebarKeyboardProvider,
        { routeKey: "nav:inbox" },
        createElement(SharedHarness),
      ),
    );
  });
  const shared = [...container.querySelectorAll("button")].find(
    button => button.textContent === "Northwind",
  );
  assert.ok(shared);
  return shared;
};

describe("sidebar shared workspace keyboard navigation", () => {
  it("collapses and expands shared groups with arrow keys", () => {
    const shared = renderShared();
    shared.focus();
    press(shared, "ArrowLeft");
    assert.equal(shared.getAttribute("aria-expanded"), "false");
    assert.equal(container.querySelectorAll("button").length, 1);
    press(shared, "ArrowRight");
    assert.equal(shared.getAttribute("aria-expanded"), "true");
    press(shared, "ArrowRight");
    assert.equal(document.activeElement?.textContent, "Q3 planning");
    press(document.activeElement!, "ArrowLeft");
    assert.equal(document.activeElement?.textContent, "Northwind");
  });
});
