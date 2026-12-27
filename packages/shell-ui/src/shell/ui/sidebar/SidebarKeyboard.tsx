import * as React from "react";
import { createTypeahead, isRTL, isTypeaheadKey, labelOf } from "@ui-sdk/core";
import type { IShellState } from "../../model/types";

export type ISidebarRowKind =
  | "account"
  | "nav"
  | "create"
  | "project"
  | "shared"
  | "thread"
  | "onboarding"
  | "profile";

export type ISidebarRowProps = {
  "data-sidebar-row": string;
  "data-sidebar-kind": ISidebarRowKind;
  "data-sidebar-parent"?: string;
  tabIndex: number;
  onFocus: () => void;
};

type ISidebarKeyboardValue = {
  activeKey: string;
  rowProps: (
    key: string,
    kind: ISidebarRowKind,
    parent?: string | null,
  ) => ISidebarRowProps;
  menuTabIndex: (rowKey: string) => number;
  isProjectOpen: (projectId: string) => boolean;
  setProjectOpen: (projectId: string, open: boolean) => void;
  onKeyDownCapture: (event: React.KeyboardEvent<HTMLElement>) => void;
};

type ISidebarExpansion = {
  expandAll: () => void;
  isProjectOpen: (projectId: string) => boolean;
  setProjectOpen: (projectId: string, open: boolean) => void;
};

type IKeyboardEventContext = {
  event: React.KeyboardEvent<HTMLElement>;
  row: HTMLElement;
  rows: HTMLElement[];
  index: number;
  key: string;
  kind: string | undefined;
};

export const sidebarRowKeys = {
  account: "account",
  create: "create",
  onboarding: "onboarding",
  profile: "profile",
  nav: (item: string) => `nav:${item}`,
  project: (id: string) => `project:${id}`,
  thread: (id: string) => `thread:${id}`,
} as const;

export const sidebarRouteRowKey = (
  state: Pick<IShellState, "activeNav" | "activeThreadId">,
): string => {
  if (
    (state.activeNav === "thread" || state.activeNav === "thread-settings") &&
    state.activeThreadId
  ) {
    return sidebarRowKeys.thread(state.activeThreadId);
  }
  if (
    state.activeNav === "inbox" ||
    state.activeNav === "cos" ||
    state.activeNav === "library" ||
    state.activeNav === "drive"
  ) {
    return sidebarRowKeys.nav(state.activeNav);
  }
  return sidebarRowKeys.nav("inbox");
};

const SidebarKeyboardContext =
  React.createContext<ISidebarKeyboardValue | null>(null);

export const useSidebarKeyboardContext = () => {
  const value = React.useContext(SidebarKeyboardContext);
  if (!value) throw new Error("Sidebar keyboard context is missing");
  return value;
};

const visibleSidebarRows = (container: HTMLElement): HTMLElement[] =>
  Array.from(
    container.querySelectorAll<HTMLElement>("[data-sidebar-row]"),
  ).filter(
    row =>
      !row.matches(":disabled") &&
      row.getAttribute("aria-disabled") !== "true" &&
      row.getClientRects().length > 0,
  );

const focusElement = (
  element: HTMLElement | undefined,
  event: React.KeyboardEvent<HTMLElement>,
) => {
  if (!element) return false;
  event.preventDefault();
  event.stopPropagation();
  element.focus({ preventScroll: false });
  return true;
};

const openRowMenu = (row: HTMLElement): boolean => {
  const wrapper = row.closest<HTMLElement>("[data-sidebar-row-wrap]");
  const menu = wrapper?.querySelector<HTMLElement>("[data-sidebar-row-menu]");
  if (!menu) return false;
  menu.focus({ preventScroll: false });
  menu.click();
  return true;
};

const isModifiedKey = (event: React.KeyboardEvent<HTMLElement>) =>
  event.ctrlKey || event.metaKey || event.altKey;

const sidebarRowFromTarget = (
  event: React.KeyboardEvent<HTMLElement>,
): HTMLElement | null => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return null;
  if (target.closest("[data-sidebar-row-menu]")) return null;
  const row = target.closest<HTMLElement>("[data-sidebar-row]");
  return row && event.currentTarget.contains(row) ? row : null;
};

const eventContext = (
  event: React.KeyboardEvent<HTMLElement>,
): IKeyboardEventContext | null => {
  if (event.defaultPrevented || isModifiedKey(event)) return null;
  const row = sidebarRowFromTarget(event);
  if (!row) return null;
  const rows = visibleSidebarRows(event.currentTarget);
  const index = rows.indexOf(row);
  if (index < 0) return null;
  return {
    event,
    row,
    rows,
    index,
    key: row.dataset.sidebarRow ?? "",
    kind: row.dataset.sidebarKind,
  };
};

const moveVertically = (context: IKeyboardEventContext): boolean => {
  const { event, rows, index } = context;
  if (event.key === "ArrowDown") return focusElement(rows[index + 1], event);
  if (event.key === "ArrowUp") {
    return focusElement(index > 0 ? rows[index - 1] : undefined, event);
  }
  if (event.key === "Home") return focusElement(rows[0], event);
  if (event.key === "End") return focusElement(rows.at(-1), event);
  return false;
};

const consumeEvent = (event: React.KeyboardEvent<HTMLElement>) => {
  event.preventDefault();
  event.stopPropagation();
};

const moveProjectForward = (
  context: IKeyboardEventContext,
  expansion: ISidebarExpansion,
  projectId: string,
): void => {
  const { event, rows, key } = context;
  if (!expansion.isProjectOpen(projectId)) {
    expansion.setProjectOpen(projectId, true);
  } else {
    focusElement(
      rows.find(item => item.dataset.sidebarParent === key),
      event,
    );
  }
  if (!event.defaultPrevented) consumeEvent(event);
};

const MENU_ROW_KINDS = new Set<string>(["account", "create", "profile"]);

const moveThreadForward = (context: IKeyboardEventContext): void => {
  const { event, row } = context;
  if (openRowMenu(row)) consumeEvent(event);
};

const moveSharedForward = (context: IKeyboardEventContext): void => {
  const { event, row, rows, key } = context;
  if (row.getAttribute("aria-expanded") === "false") row.click();
  else
    focusElement(
      rows.find(item => item.dataset.sidebarParent === key),
      event,
    );
  consumeEvent(event);
};

const moveForward = (
  context: IKeyboardEventContext,
  expansion: ISidebarExpansion,
): void => {
  const { event, row, key, kind } = context;
  if (event.key !== (isRTL(row) ? "ArrowLeft" : "ArrowRight")) return;
  if (kind === "project") {
    moveProjectForward(context, expansion, key.slice("project:".length));
    return;
  }
  if (kind === "shared") {
    moveSharedForward(context);
    return;
  }
  if (kind === "thread") {
    moveThreadForward(context);
    return;
  }
  if (kind && MENU_ROW_KINDS.has(kind)) {
    row.click();
    consumeEvent(event);
  }
};

const moveBackward = (
  context: IKeyboardEventContext,
  expansion: ISidebarExpansion,
): void => {
  const { event, row, rows, key, kind } = context;
  if (event.key !== (isRTL(row) ? "ArrowRight" : "ArrowLeft")) return;
  if (
    kind === "project" &&
    expansion.isProjectOpen(key.slice("project:".length))
  ) {
    expansion.setProjectOpen(key.slice("project:".length), false);
    consumeEvent(event);
    return;
  }
  if (kind === "shared" && row.getAttribute("aria-expanded") === "true") {
    row.click();
    consumeEvent(event);
    return;
  }
  const parent = row.dataset.sidebarParent;
  if (parent) {
    focusElement(
      rows.find(item => item.dataset.sidebarRow === parent),
      event,
    );
  }
};

const handleContextMenuKey = (context: IKeyboardEventContext): boolean => {
  const { event, row } = context;
  if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) {
    return false;
  }
  if (!openRowMenu(row)) return false;
  consumeEvent(event);
  return true;
};

const moveByTypeahead = (
  context: IKeyboardEventContext,
  typeahead: React.RefObject<ReturnType<typeof createTypeahead>>,
): void => {
  const { event, rows, index } = context;
  if (event.key === "Escape") {
    typeahead.current?.reset();
    return;
  }
  if (!isTypeaheadKey(event.nativeEvent)) return;
  const labels = rows.map(
    item => labelOf(item) || item.getAttribute("aria-label") || "",
  );
  const found = typeahead.current?.(event.key, labels, index) ?? -1;
  if (found >= 0) focusElement(rows[found], event);
};

const handleSidebarKeyDown = (
  context: IKeyboardEventContext,
  expansion: ISidebarExpansion,
  typeahead: React.RefObject<ReturnType<typeof createTypeahead>>,
): void => {
  const { event } = context;
  if (handleContextMenuKey(context) || moveVertically(context)) return;
  if (event.key === "*") {
    expansion.expandAll();
    consumeEvent(event);
    return;
  }
  moveForward(context, expansion);
  if (event.defaultPrevented) return;
  moveBackward(context, expansion);
  if (event.defaultPrevented) return;
  moveByTypeahead(context, typeahead);
};

const useSidebarActiveKey = (routeKey: string) => {
  const [state, setState] = React.useState({ routeKey, activeKey: routeKey });
  if (state.routeKey !== routeKey) {
    setState({ routeKey, activeKey: routeKey });
  }
  const activeKey = state.routeKey === routeKey ? state.activeKey : routeKey;
  const setActiveKey = React.useCallback(
    (key: string) => {
      setState(current =>
        current.routeKey === routeKey
          ? { ...current, activeKey: key }
          : { routeKey, activeKey: key },
      );
    },
    [routeKey],
  );
  return [activeKey, setActiveKey] as const;
};

const useSidebarExpansion = (): ISidebarExpansion => {
  const [collapsed, setCollapsed] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const expandAll = React.useCallback(() => setCollapsed(new Set()), []);
  const isProjectOpen = React.useCallback(
    (projectId: string) => !collapsed.has(projectId),
    [collapsed],
  );
  const setProjectOpen = React.useCallback(
    (projectId: string, open: boolean) => {
      setCollapsed(current => {
        const isCollapsed = current.has(projectId);
        if (open ? !isCollapsed : isCollapsed) return current;
        const next = new Set(current);
        if (open) next.delete(projectId);
        else next.add(projectId);
        return next;
      });
    },
    [],
  );
  return { expandAll, isProjectOpen, setProjectOpen };
};

const useSidebarKeyboardBindings = (
  activeKey: string,
  setActiveKey: (key: string) => void,
  expansion: ISidebarExpansion,
) => {
  const typeahead = React.useRef(createTypeahead(1500));
  const rowProps = React.useCallback(
    (
      key: string,
      kind: ISidebarRowKind,
      parent?: string | null,
    ): ISidebarRowProps => ({
      "data-sidebar-row": key,
      "data-sidebar-kind": kind,
      ...(parent ? { "data-sidebar-parent": parent } : {}),
      tabIndex: activeKey === key ? 0 : -1,
      onFocus: () => setActiveKey(key),
    }),
    [activeKey, setActiveKey],
  );
  const menuTabIndex = React.useCallback(
    (rowKey: string) => (activeKey === rowKey ? 0 : -1),
    [activeKey],
  );
  const onKeyDownCapture = React.useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      const context = eventContext(event);
      if (context) handleSidebarKeyDown(context, expansion, typeahead);
    },
    [expansion],
  );
  return { rowProps, menuTabIndex, onKeyDownCapture };
};

export function SidebarKeyboardProvider({
  routeKey,
  children,
}: {
  routeKey: string;
  children?: React.ReactNode;
}) {
  const [activeKey, setActiveKey] = useSidebarActiveKey(routeKey);
  const expansion = useSidebarExpansion();
  const bindings = useSidebarKeyboardBindings(
    activeKey,
    setActiveKey,
    expansion,
  );
  const value = React.useMemo<ISidebarKeyboardValue>(
    () => ({
      activeKey,
      ...bindings,
      isProjectOpen: expansion.isProjectOpen,
      setProjectOpen: expansion.setProjectOpen,
    }),
    [activeKey, bindings, expansion],
  );
  return (
    <SidebarKeyboardContext.Provider value={value}>
      <div
        style={{ display: "contents" }}
        onKeyDownCapture={bindings.onKeyDownCapture}
      >
        {children}
      </div>
    </SidebarKeyboardContext.Provider>
  );
}
