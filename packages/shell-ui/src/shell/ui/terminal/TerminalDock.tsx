import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IShellTab } from "@uikit/shell-api/contracts";
import { Button } from "@/components/ui/button";
import { PlusIcon, TerminalIcon, XIcon } from "lucide-react";
import { shell } from "../../shell";
import {
  clampTerminalHeight,
  TERMINAL_MAX_HEIGHT,
  TERMINAL_MIN_HEIGHT,
} from "../../engine/terminal";
import type { IShellTransport } from "../../transport/types";
import { BottomPanelResizer } from "../panel-resizer";
import { TerminalSession } from "./TerminalSession";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const activeTabKey = (workspaceId: string, sandboxId: string) =>
  `shell-terminal-tab:${workspaceId}:${sandboxId}`;

const readStoredTabId = (workspaceId: string, sandboxId: string) => {
  try {
    return globalThis.localStorage?.getItem(
      activeTabKey(workspaceId, sandboxId),
    );
  } catch {
    return null;
  }
};

const writeStoredTabId = (
  workspaceId: string,
  sandboxId: string,
  tabId: string | null,
) => {
  try {
    const key = activeTabKey(workspaceId, sandboxId);
    if (tabId) globalThis.localStorage?.setItem(key, tabId);
    else globalThis.localStorage?.removeItem(key);
  } catch {
    // Storage can be unavailable in private or embedded contexts.
  }
};

const loadOrCreateTabs = async (
  transport: IShellTransport,
  workspaceId: string,
  sandboxId: string,
) => {
  const listed =
    (await transport.listShellTabs?.(workspaceId, sandboxId)) ?? [];
  if (listed.length > 0 || !transport.createShellTab) return listed;
  return [await transport.createShellTab(workspaceId, sandboxId)];
};

const chooseActiveTab = (
  tabs: readonly IShellTab[],
  workspaceId: string,
  sandboxId: string,
) => {
  const stored = readStoredTabId(workspaceId, sandboxId);
  const active = tabs.find(tab => tab.id === stored)?.id ?? tabs[0]?.id ?? null;
  writeStoredTabId(workspaceId, sandboxId, active);
  return active;
};

const nextTabAfterClose = (tabs: readonly IShellTab[], closedId: string) => {
  const remaining = tabs.filter(tab => tab.id !== closedId);
  const index = tabs.findIndex(tab => tab.id === closedId);
  return remaining[Math.min(index, remaining.length - 1)]?.id ?? null;
};

const useTerminalTabsSource = (
  transport: IShellTransport,
  workspaceId: string,
  sandboxId: string,
) => {
  const [tabs, setTabs] = React.useState<IShellTab[] | null>(null);
  const [activeTabId, setActiveTabId] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const selectTab = React.useCallback(
    (tabId: string) => {
      setActiveTabId(tabId);
      writeStoredTabId(workspaceId, sandboxId, tabId);
    },
    [workspaceId, sandboxId],
  );

  React.useEffect(() => {
    if (!workspaceId || !sandboxId) return;
    let alive = true;
    void loadOrCreateTabs(transport, workspaceId, sandboxId)
      .then(loaded => {
        if (!alive) return;
        setError("");
        setTabs(loaded);
        setActiveTabId(chooseActiveTab(loaded, workspaceId, sandboxId));
      })
      .catch(cause => {
        if (!alive) return;
        setTabs([]);
        setError(
          cause instanceof Error ? cause.message : "Terminal request failed",
        );
      });
    return () => {
      alive = false;
    };
  }, [transport, workspaceId, sandboxId]);

  return {
    tabs,
    activeTabId,
    error,
    setTabs,
    setActiveTabId,
    setError,
    selectTab,
  };
};

const useCreateTab = (
  transport: IShellTransport,
  workspaceId: string,
  sandboxId: string,
  busy: boolean,
  setBusy: (busy: boolean) => void,
  setTabs: React.Dispatch<React.SetStateAction<IShellTab[] | null>>,
  selectTab: (tabId: string) => void,
  setError: (error: string) => void,
) =>
  React.useCallback(async () => {
    if (busy || !transport.createShellTab) return;
    setBusy(true);
    setError("");
    try {
      const tab = await transport.createShellTab(workspaceId, sandboxId);
      setTabs(current => [...(current ?? []), tab]);
      selectTab(tab.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add tab");
    } finally {
      setBusy(false);
    }
  }, [
    busy,
    selectTab,
    setBusy,
    setError,
    setTabs,
    transport,
    workspaceId,
    sandboxId,
  ]);

const useCloseTab = (
  transport: IShellTransport,
  workspaceId: string,
  sandboxId: string,
  busy: boolean,
  tabs: IShellTab[] | null,
  activeTabId: string | null,
  setBusy: (busy: boolean) => void,
  setTabs: React.Dispatch<React.SetStateAction<IShellTab[] | null>>,
  setActiveTabId: (tabId: string | null) => void,
  setError: (error: string) => void,
) =>
  React.useCallback(
    async (tabId: string) => {
      if (busy || !transport.closeShellTab) return true;
      setBusy(true);
      setError("");
      try {
        await transport.closeShellTab(workspaceId, sandboxId, tabId);
        const current = tabs ?? [];
        const remaining = current.filter(tab => tab.id !== tabId);
        setTabs(remaining);
        if (activeTabId === tabId) {
          const next = nextTabAfterClose(current, tabId);
          setActiveTabId(next);
          writeStoredTabId(workspaceId, sandboxId, next);
        }
        return remaining.length > 0;
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : "Could not close tab",
        );
        return true;
      } finally {
        setBusy(false);
      }
    },
    [
      activeTabId,
      busy,
      sandboxId,
      setActiveTabId,
      setBusy,
      setError,
      setTabs,
      tabs,
      transport,
      workspaceId,
    ],
  );

const useTerminalTabs = (
  transport: IShellTransport,
  workspaceId: string,
  sandboxId: string,
) => {
  const source = useTerminalTabsSource(transport, workspaceId, sandboxId);
  const [busy, setBusy] = React.useState(false);
  const createTab = useCreateTab(
    transport,
    workspaceId,
    sandboxId,
    busy,
    setBusy,
    source.setTabs,
    source.selectTab,
    source.setError,
  );
  const closeTab = useCloseTab(
    transport,
    workspaceId,
    sandboxId,
    busy,
    source.tabs,
    source.activeTabId,
    setBusy,
    source.setTabs,
    source.setActiveTabId,
    source.setError,
  );
  return {
    tabs: source.tabs,
    activeTabId: source.activeTabId,
    error: source.error,
    busy,
    selectTab: source.selectTab,
    createTab,
    closeTab,
  };
};

function TerminalTab({
  tab,
  active,
  onSelect,
  onClose,
}: {
  tab: IShellTab;
  active: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  return (
    <div className="shell-terminal-tab" data-active={active ? "" : undefined}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        className="shell-terminal-tab-label"
        onClick={onSelect}
      >
        {tab.title}
      </button>
      <button
        type="button"
        className="shell-terminal-tab-close"
        aria-label={`Close ${tab.title}`}
        title="Close tab"
        onClick={onClose}
      >
        <XIcon size={12} aria-hidden="true" />
      </button>
    </div>
  );
}

function TerminalTabsStrip({
  tabs,
  activeTabId,
  onSelect,
  onCloseTab,
}: {
  tabs: readonly IShellTab[];
  activeTabId: string | null;
  onSelect: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
}) {
  return (
    <div
      className="shell-terminal-tabs"
      role="tablist"
      aria-label="Terminal tabs"
    >
      {tabs.map(tab => (
        <TerminalTab
          key={tab.id}
          tab={tab}
          active={tab.id === activeTabId}
          onSelect={() => onSelect(tab.id)}
          onClose={() => onCloseTab(tab.id)}
        />
      ))}
    </div>
  );
}

function TerminalDockControls({
  busy,
  onNew,
  onCloseDock,
}: {
  busy: boolean;
  onNew: () => void;
  onCloseDock: () => void;
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="New terminal tab"
        title="New tab"
        disabled={busy}
        onClick={onNew}
      >
        <PlusIcon size={14} aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close workspace shell"
        title="Close shell"
        onClick={onCloseDock}
      >
        <XIcon size={14} aria-hidden="true" />
      </Button>
    </>
  );
}

function TerminalDockHeader({
  name,
  tabs,
  activeTabId,
  busy,
  onSelect,
  onNew,
  onCloseTab,
  onCloseDock,
}: {
  name: string;
  tabs: readonly IShellTab[];
  activeTabId: string | null;
  busy: boolean;
  onSelect: (tabId: string) => void;
  onNew: () => void;
  onCloseTab: (tabId: string) => void;
  onCloseDock: () => void;
}) {
  return (
    <header className="shell-terminal-head">
      <span className="shell-terminal-title">
        <TerminalIcon size={14} aria-hidden="true" />
        <strong>{name}</strong>
        <span>Shell</span>
      </span>
      <TerminalTabsStrip
        tabs={tabs}
        activeTabId={activeTabId}
        onSelect={onSelect}
        onCloseTab={onCloseTab}
      />
      <TerminalDockControls
        busy={busy}
        onNew={onNew}
        onCloseDock={onCloseDock}
      />
    </header>
  );
}

function TerminalDockBody({
  workspaceId,
  sandboxId,
  tabs,
  activeTabId,
  error,
}: {
  workspaceId: string;
  sandboxId: string;
  tabs: IShellTab[] | null;
  activeTabId: string | null;
  error: string;
}) {
  return (
    <div className="shell-terminal-body">
      {error ? (
        <p className="shell-terminal-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="shell-terminal-panels">
        {(tabs ?? []).map(tab => (
          <div
            key={tab.id}
            className="shell-terminal-panel"
            role="tabpanel"
            aria-label={tab.title}
            hidden={tab.id !== activeTabId}
          >
            <TerminalSession
              key={`${workspaceId}:${sandboxId}:${tab.id}`}
              workspaceId={workspaceId}
              sandboxId={sandboxId}
              tabId={tab.id}
              active={tab.id === activeTabId}
            />
          </div>
        ))}
      </div>
      {tabs === null && !error ? (
        <div className="shell-terminal-status" role="status">
          <span>Loading terminal tabs…</span>
        </div>
      ) : null}
    </div>
  );
}

function TerminalDockResizer({
  height,
  onResize,
}: {
  height: number;
  onResize: (height: number) => void;
}) {
  return (
    <BottomPanelResizer
      height={height}
      min={TERMINAL_MIN_HEIGHT}
      max={TERMINAL_MAX_HEIGHT}
      label="Resize workspace shell"
      onResize={onResize}
      clamp={clampTerminalHeight}
    />
  );
}

const useCloseTerminalTab = (
  api: ShellApi,
  close: (tabId: string) => Promise<boolean>,
) =>
  React.useCallback(
    async (tabId: string) => {
      const remaining = await close(tabId);
      if (!remaining) api.closeTerminal();
    },
    [api, close],
  );

function TerminalDockContent({
  state,
  api,
  transport,
  workspaceId,
  sandboxId,
  sandboxName,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  workspaceId: string;
  sandboxId: string;
  sandboxName: string;
}) {
  const tabs = useTerminalTabs(transport, workspaceId, sandboxId);
  const closeTab = useCloseTerminalTab(api, tabs.closeTab);
  const style = {
    "--shell-terminal-height": `${state.terminalHeight}px`,
  } as React.CSSProperties;
  return (
    <section
      className="shell-terminal-dock"
      style={style}
      aria-label="Workspace shell"
    >
      <TerminalDockResizer
        height={state.terminalHeight}
        onResize={api.setTerminalHeight}
      />
      <TerminalDockHeader
        name={sandboxName}
        tabs={tabs.tabs ?? []}
        activeTabId={tabs.activeTabId}
        busy={tabs.busy}
        onSelect={tabs.selectTab}
        onNew={() => void tabs.createTab()}
        onCloseTab={tabId => void closeTab(tabId)}
        onCloseDock={api.closeTerminal}
      />
      <TerminalDockBody
        workspaceId={workspaceId}
        sandboxId={sandboxId}
        tabs={tabs.tabs}
        activeTabId={tabs.activeTabId}
        error={tabs.error}
      />
    </section>
  );
}

export function TerminalDock({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
}) {
  if (!state.terminalOpen || !state.home || !state.terminalSandboxId) {
    return null;
  }
  const sandboxName =
    state.home.sandboxes.find(item => item.id === state.terminalSandboxId)
      ?.name ?? "Workspace";
  return (
    <TerminalDockContent
      key={`${state.home.workspace.id}:${state.terminalSandboxId}`}
      state={state}
      api={api}
      transport={transport}
      workspaceId={state.home.workspace.id}
      sandboxId={state.terminalSandboxId}
      sandboxName={sandboxName}
    />
  );
}
