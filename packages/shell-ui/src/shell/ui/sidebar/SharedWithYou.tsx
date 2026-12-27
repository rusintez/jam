import * as React from "react";
import type {
  IThreadSummary,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "@uikit/shell-api/contracts";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenuButton,
} from "@/components/ui/sidebar";
import { ChevronDownIcon, LockIcon } from "lucide-react";
import { memberAccounts } from "../../engine/accounts";
import {
  sharedWorkspaceKey,
  sharedWorkspaceThreads,
} from "../../engine/shared-workspaces";
import type { IShellTransport } from "../../transport/types";
import { AccountLogoBox } from "./AccountLogo";
import { sidebarRowKeys, useSidebarKeyboardContext } from "./SidebarKeyboard";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not load shared threads.";

type ISharedHomeLoad =
  | { id: string; home: IWorkspaceHome; error: null }
  | { id: string; home: null; error: string };

type ISharedHomesState = {
  homes: Readonly<Record<string, IWorkspaceHome>>;
  errors: Readonly<Record<string, string>>;
};

const loadWorkspaceHome = async (
  transport: IShellTransport,
  id: string,
): Promise<ISharedHomeLoad> => {
  try {
    return { id, home: await transport.listWorkspace(id), error: null };
  } catch (error) {
    return { id, home: null, error: errorText(error) };
  }
};

const mergeSharedHomes = (
  previous: ISharedHomesState,
  results: readonly ISharedHomeLoad[],
): ISharedHomesState => {
  const homes = { ...previous.homes };
  const errors = { ...previous.errors };
  for (const result of results) {
    if (result.home) {
      homes[result.id] = result.home;
      delete errors[result.id];
    } else {
      errors[result.id] = result.error;
    }
  }
  return { homes, errors };
};

const activeMemberWorkspaceId = (home: IWorkspaceHome | null) =>
  home?.role === "member" ? home.workspace.id : null;

const useSharedHomes = (
  workspaces: readonly IWorkspaceSummary[],
  activeHome: IWorkspaceHome | null,
  transport?: IShellTransport,
) => {
  const [state, setState] = React.useState<ISharedHomesState>({
    homes: {},
    errors: {},
  });
  const activeId = activeMemberWorkspaceId(activeHome);
  const pendingKey = workspaces
    .filter(workspace => workspace.id !== activeId)
    .map(workspace => workspace.id)
    .join(",");
  React.useEffect(() => {
    if (!transport || !pendingKey) return;
    let alive = true;
    const ids = pendingKey.split(",");
    void Promise.all(ids.map(id => loadWorkspaceHome(transport, id))).then(
      results => {
        if (alive) setState(previous => mergeSharedHomes(previous, results));
      },
    );
    return () => {
      alive = false;
    };
  }, [pendingKey, transport]);
  return {
    homeFor: (workspaceId: string) =>
      workspaceId === activeId
        ? activeHome
        : (state.homes[workspaceId] ?? null),
    errorFor: (workspaceId: string) => state.errors[workspaceId] ?? null,
  };
};

function SharedThreadRow({
  thread,
  active,
  onOpen,
}: {
  thread: IThreadSummary;
  active: boolean;
  onOpen: () => void;
}) {
  const keyboard = useSidebarKeyboardContext();
  const rowKey = sidebarRowKeys.thread(thread.id);
  const parentKey = sharedWorkspaceKey(thread.workspaceId);
  return (
    <div className="shell-thread-row-wrap" data-sidebar-row-wrap="">
      <SidebarMenuButton
        isActive={active}
        className="shell-shared-thread-button h-auto min-h-7 justify-start whitespace-normal px-2 py-1.5"
        {...keyboard.rowProps(rowKey, "thread", parentKey)}
        aria-current={active ? "page" : undefined}
        onClick={onOpen}
      >
        <span className="shell-thread-row-top">
          <span
            className="shell-readonly-mark"
            title="Shared thread"
            aria-label="Shared thread"
          >
            <LockIcon size={12} aria-hidden="true" />
          </span>
          <span className="shell-thread-row-title">{thread.title}</span>
        </span>
      </SidebarMenuButton>
    </div>
  );
}

function SharedThreadList({
  home,
  error,
  activeThreadId,
  onOpenThread,
}: {
  home: IWorkspaceHome | null;
  error: string | null;
  activeThreadId: string | null;
  onOpenThread: (workspaceId: string, threadId: string) => void;
}) {
  if (error) return <p className="shell-sidebar-empty">{error}</p>;
  if (!home)
    return <p className="shell-sidebar-empty">Loading shared threads…</p>;
  const threads = sharedWorkspaceThreads(home);
  if (!threads.length)
    return <p className="shell-sidebar-empty">No shared threads.</p>;
  return (
    <div className="shell-project-threads">
      {threads.map(thread => (
        <SharedThreadRow
          key={thread.id}
          thread={thread}
          active={activeThreadId === thread.id}
          onOpen={() => onOpenThread(home.workspace.id, thread.id)}
        />
      ))}
    </div>
  );
}

function SharedWorkspaceGroup({
  workspace,
  home,
  error,
  open,
  activeThreadId,
  onOpenChange,
  onOpenThread,
}: {
  workspace: IWorkspaceSummary;
  home: IWorkspaceHome | null;
  error: string | null;
  open: boolean;
  activeThreadId: string | null;
  onOpenChange: (open: boolean) => void;
  onOpenThread: (workspaceId: string, threadId: string) => void;
}) {
  const keyboard = useSidebarKeyboardContext();
  const rowKey = sharedWorkspaceKey(workspace.id);
  return (
    <Collapsible
      className="shell-shared-group"
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="shell-project-head" data-sidebar-row-wrap="">
        <CollapsibleTrigger
          className="shell-project-trigger flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm font-medium text-sidebar-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          {...keyboard.rowProps(rowKey, "shared")}
        >
          <AccountLogoBox size="sm" imageUrl={workspace.imageUrl} />
          <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
          <ChevronDownIcon
            className="shell-project-chevron size-4"
            aria-hidden="true"
          />
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent className="shell-project-panel">
        <SharedThreadList
          home={home}
          error={error}
          activeThreadId={activeThreadId}
          onOpenThread={onOpenThread}
        />
      </CollapsibleContent>
    </Collapsible>
  );
}

type ISharedGroupsProps = {
  workspaces: readonly IWorkspaceSummary[];
  activeHome: IWorkspaceHome | null;
  activeThreadId: string | null;
  transport?: IShellTransport;
  onOpenThread: (workspaceId: string, threadId: string) => void;
};

function SharedGroups({
  workspaces,
  activeHome,
  activeThreadId,
  transport,
  onOpenThread,
}: ISharedGroupsProps) {
  const activeId = activeMemberWorkspaceId(activeHome);
  const { homeFor, errorFor } = useSharedHomes(
    workspaces,
    activeHome,
    transport,
  );
  const [openOverrides, setOpenOverrides] = React.useState<
    Readonly<Record<string, boolean>>
  >({});
  const isOpen = (workspaceId: string) =>
    openOverrides[workspaceId] ?? workspaceId === activeId;
  const setOpen = (workspaceId: string, open: boolean) =>
    setOpenOverrides(previous => ({ ...previous, [workspaceId]: open }));
  return (
    <section className="shell-shared" aria-label="Shared with you">
      <div className="shell-sidebar-section-head">
        <SidebarGroupLabel>Shared with you</SidebarGroupLabel>
      </div>
      {workspaces.map(workspace => (
        <SharedWorkspaceGroup
          key={workspace.id}
          workspace={workspace}
          home={homeFor(workspace.id)}
          error={errorFor(workspace.id)}
          open={isOpen(workspace.id)}
          activeThreadId={activeThreadId}
          onOpenChange={open => setOpen(workspace.id, open)}
          onOpenThread={onOpenThread}
        />
      ))}
    </section>
  );
}

type ISharedWithYouProps = Omit<ISharedGroupsProps, "workspaces"> & {
  accounts: readonly IWorkspaceSummary[];
};

export function SharedWithYou({
  accounts,
  activeHome,
  activeThreadId,
  transport,
  onOpenThread,
}: ISharedWithYouProps) {
  const workspaces = memberAccounts(accounts);
  if (!workspaces.length) return null;
  return (
    <SidebarGroup className="shell-sidebar-projects-group shell-shared-group-root gap-0 p-0 group-data-[collapsible=icon]:hidden">
      <SidebarGroupContent>
        <SharedGroups
          workspaces={workspaces}
          activeHome={activeHome}
          activeThreadId={activeThreadId}
          transport={transport}
          onOpenThread={onOpenThread}
        />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
