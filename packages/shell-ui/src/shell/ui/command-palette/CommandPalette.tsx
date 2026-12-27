import * as React from "react";
import { useNavigate, type NavigateFunction } from "react-router-dom";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
} from "@/components/ui/command";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import { memberAccounts } from "../../engine/accounts";
import { rankPaletteEntries } from "../../engine/palette-search";
import { capabilitiesForAccount } from "../../engine/permissions";
import { accountLibraryPath } from "../../engine/routes";
import { sharedThreadEntries } from "../../engine/shared-workspaces";
import type { IShellTransport } from "../../transport/types";
import { useWorkspaceSetup } from "../setup/WorkspaceSetupProvider";
import { useShellTheme } from "../theme";
import { useSharedHomes } from "../use-shared-homes";
import {
  accountEntries,
  appearanceEntries,
  currentThreadEntries,
  navigationEntries,
  sessionEntries,
} from "./GeneralGroups";
import { PaletteItem } from "./PaletteItem";
import { resourceEntries } from "./ResourceGroups";
import { threadEntries } from "./ThreadGroups";
import type {
  IPaletteEntry,
  IPaletteProps,
  PaletteApi,
  PaletteState,
} from "./types";

type IAssetCache = {
  workspaceId: string;
  items: IArtifactSummary[];
};

const usePaletteShortcut = () => {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "k"
      ) {
        return;
      }
      event.preventDefault();
      setOpen(current => !current);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);
  return { open, setOpen };
};

const usePaletteAssets = (
  open: boolean,
  transport: IShellTransport,
  workspaceId: string,
) => {
  const [assets, setAssets] = React.useState<IAssetCache | null>(null);
  const canLoadAssets = Boolean(
    workspaceId && transport.listWorkspaceArtifacts,
  );
  React.useEffect(() => {
    if (!open || !workspaceId || !transport.listWorkspaceArtifacts) return;
    let alive = true;
    void transport
      .listWorkspaceArtifacts(workspaceId)
      .then(next => {
        if (alive) setAssets({ workspaceId, items: next.artifacts });
      })
      .catch(() => {
        if (alive) setAssets({ workspaceId, items: [] });
      });
    return () => {
      alive = false;
    };
  }, [open, transport, workspaceId]);
  const artifacts = assets?.workspaceId === workspaceId ? assets.items : null;
  return { artifacts, canLoadAssets };
};

const usePaletteActions = (
  setOpen: React.Dispatch<React.SetStateAction<boolean>>,
  api: PaletteApi,
  accountId: string,
  navigate: NavigateFunction,
) => {
  const run = (action: () => void | Promise<void>) => {
    setOpen(false);
    window.setTimeout(() => {
      try {
        void Promise.resolve(action()).catch(error => {
          api.setError(
            error instanceof Error ? error.message : "Command failed",
          );
        });
      } catch (error) {
        api.setError(error instanceof Error ? error.message : "Command failed");
      }
    }, 0);
  };
  const openLibrary = (params?: Record<string, string>) => {
    if (!accountId) return;
    const search = params ? new URLSearchParams(params).toString() : "";
    navigate({
      pathname: accountLibraryPath(accountId),
      search: search ? `?${search}` : "",
    });
  };
  return { run, openLibrary };
};

const usePaletteEntries = (props: IPaletteProps): IPaletteEntry[] => {
  const { restore: restoreSetup } = useWorkspaceSetup();
  const { preference, setPreference } = useShellTheme();
  return [
    ...navigationEntries(props),
    ...sessionEntries(props, restoreSetup),
    ...appearanceEntries(props, preference, setPreference),
    ...accountEntries(props),
    ...currentThreadEntries(props),
    ...threadEntries(props),
    ...resourceEntries(props),
  ];
};

function PaletteCommandList({
  paletteProps,
  query,
}: {
  paletteProps: IPaletteProps;
  query: string;
}) {
  const entries = usePaletteEntries(paletteProps);
  const groups = rankPaletteEntries(entries, query);
  return (
    <CommandList className="shell-command-list">
      <CommandEmpty>No matching commands.</CommandEmpty>
      {groups.map(group => (
        <CommandGroup key={group.heading} heading={group.heading}>
          {group.entries.map(entry => (
            <PaletteItem
              key={entry.id}
              id={entry.id}
              label={entry.label}
              hint={entry.hint}
              icon={entry.icon}
              shortcut={entry.shortcut}
              selected={entry.selected}
              disabled={entry.disabled}
              onSelect={entry.onSelect}
            />
          ))}
        </CommandGroup>
      ))}
    </CommandList>
  );
}

function PaletteFooter() {
  return (
    <div className="shell-command-footer">
      <span>Search across the whole workspace</span>
      <span className="shell-command-keys">
        <kbd>↑</kbd>
        <kbd>↓</kbd>
        navigate
        <kbd>↵</kbd>
        open
        <kbd>esc</kbd>
        close
        <kbd>⌘K</kbd>
        toggle
      </span>
    </div>
  );
}

function PaletteDialog({
  open,
  setOpen,
  paletteProps,
}: {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  paletteProps: IPaletteProps;
}) {
  const [query, setQuery] = React.useState("");
  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Command palette"
      description="Search commands, accounts, projects, threads, workspaces, assets, and library resources."
      className="shell-command-dialog"
      shouldFilter={false}
    >
      <CommandInput
        placeholder="Type a command or search…"
        aria-label="Command palette search"
        onValueChange={setQuery}
      />
      <PaletteCommandList paletteProps={paletteProps} query={query} />
      <PaletteFooter />
    </CommandDialog>
  );
}

const useSharedPaletteThreads = (
  state: PaletteState,
  transport: IShellTransport,
  open: boolean,
) => {
  const accounts = memberAccounts(state.me?.workspaces ?? []);
  const homes = useSharedHomes(accounts, state.home, transport, open);
  const homesById = Object.fromEntries(
    accounts.map(account => [account.id, homes.homeFor(account.id)]),
  );
  const listed = new Set(state.home?.threads.map(thread => thread.id) ?? []);
  return sharedThreadEntries(accounts, homesById, listed);
};

export function CommandPalette({
  state,
  api,
  transport,
  onSignOut,
}: {
  state: PaletteState;
  api: PaletteApi;
  transport: IShellTransport;
  onSignOut: () => Promise<void>;
}) {
  const navigate = useNavigate();
  const { open, setOpen } = usePaletteShortcut();
  const workspaceId = state.home?.workspace.id ?? state.activeAccountId ?? "";
  const accountId = state.activeAccountId ?? state.home?.workspace.id ?? "";
  const { artifacts, canLoadAssets } = usePaletteAssets(
    open,
    transport,
    workspaceId,
  );
  const { run, openLibrary } = usePaletteActions(
    setOpen,
    api,
    accountId,
    navigate,
  );
  const sharedThreads = useSharedPaletteThreads(state, transport, open);
  const paletteProps: IPaletteProps = {
    state,
    api,
    transport,
    capabilities: capabilitiesForAccount(state.me, state.home),
    artifacts,
    sharedThreads,
    canLoadAssets,
    openLibrary,
    onSignOut,
    run,
  };
  return (
    <PaletteDialog
      key={open ? "open" : "closed"}
      open={open}
      setOpen={setOpen}
      paletteProps={paletteProps}
    />
  );
}
