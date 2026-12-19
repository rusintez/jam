import * as React from "react";
import { useNavigate, type NavigateFunction } from "react-router-dom";
import {
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandList,
} from "@/components/ui/command";
import type { IArtifactSummary } from "@uikit/shell-api/contracts";
import { capabilitiesForAccount } from "../../engine/permissions";
import { accountLibraryPath } from "../../engine/routes";
import type { IShellTransport } from "../../transport/types";
import {
  AccountsGroup,
  AppearanceGroup,
  CurrentThreadGroup,
  InboxGroup,
  NavigationGroup,
  ProjectsGroup,
  SessionGroup,
  ThreadsGroup,
} from "./GeneralGroups";
import { AssetsGroup, LibraryGroup, WorkspacesGroup } from "./ResourceGroups";
import type { IPaletteProps, PaletteApi, PaletteState } from "./types";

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

function PaletteCommandList({ paletteProps }: { paletteProps: IPaletteProps }) {
  return (
    <CommandList className="shell-command-list">
      <CommandEmpty>No matching commands.</CommandEmpty>
      <NavigationGroup {...paletteProps} />
      <SessionGroup {...paletteProps} />
      <AppearanceGroup {...paletteProps} />
      <AccountsGroup {...paletteProps} />
      <CurrentThreadGroup {...paletteProps} />
      <InboxGroup {...paletteProps} />
      <ProjectsGroup {...paletteProps} />
      <ThreadsGroup {...paletteProps} />
      <WorkspacesGroup {...paletteProps} />
      <AssetsGroup {...paletteProps} />
      <LibraryGroup {...paletteProps} />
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
  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Command palette"
      description="Search commands, accounts, projects, threads, workspaces, assets, and library resources."
      className="shell-command-dialog"
    >
      <CommandInput
        placeholder="Type a command or search…"
        aria-label="Command palette search"
      />
      <PaletteCommandList paletteProps={paletteProps} />
      <PaletteFooter />
    </CommandDialog>
  );
}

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
  const paletteProps: IPaletteProps = {
    state,
    api,
    transport,
    capabilities: capabilitiesForAccount(state.me, state.home),
    artifacts,
    canLoadAssets,
    openLibrary,
    onSignOut,
    run,
  };
  return (
    <PaletteDialog open={open} setOpen={setOpen} paletteProps={paletteProps} />
  );
}
