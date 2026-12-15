import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area";
import { InboxIcon, LibraryIcon, SparklesIcon } from "lucide-react";
import { shell } from "../../shell";
import {
  capabilitiesForWorkspace,
  visibleNavItems,
} from "../../engine/permissions";
import { groupThreads } from "../../engine/threads";
import { Avatar } from "../avatar";
import { ThreadRow } from "./ThreadRow";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const NAV_META = {
  inbox: { label: "Inbox", icon: <InboxIcon size={15} /> },
  cos: { label: "CoS", icon: <SparklesIcon size={15} /> },
  library: { label: "Library", icon: <LibraryIcon size={15} /> },
} as const;

function ProjectList({ state, api }: { state: ShellState; api: ShellApi }) {
  const home = state.home;
  if (!home) return null;
  const groups = groupThreads(home.projects, home.threads);
  return (
    <nav className="shell-projects" aria-label="Projects and threads">
      {groups.length === 0 ? (
        <p className="shell-sidebar-empty">No threads yet.</p>
      ) : null}
      {groups.map(group => (
        <Collapsible
          className="shell-project-group"
          key={group.project?.id ?? "ungrouped"}
          defaultOpen
        >
          <CollapsibleTrigger className="shell-project-trigger">
            <span className="shell-project-title">
              {group.project ? group.project.name : "Unfiled"}
            </span>
          </CollapsibleTrigger>
          <CollapsiblePanel className="shell-project-panel">
            <div className="shell-project-threads">
              {group.threads.map(thread => (
                <ThreadRow
                  key={thread.id}
                  thread={thread}
                  active={
                    state.activeNav === "thread" &&
                    state.activeThreadId === thread.id
                  }
                  onOpen={() => api.openThread(thread.id)}
                />
              ))}
            </div>
          </CollapsiblePanel>
        </Collapsible>
      ))}
    </nav>
  );
}

function SidebarNav({
  state,
  api,
  inboxCount,
}: {
  state: ShellState;
  api: ShellApi;
  inboxCount: number;
}) {
  const me = state.me;
  if (!me) return null;
  const capabilities = capabilitiesForWorkspace(me, state.home);
  return (
    <div className="shell-sidebar-nav">
      {visibleNavItems(capabilities).map(item => {
        const meta = NAV_META[item];
        const active = state.activeNav === item;
        return (
          <Button
            key={item}
            className="shell-nav-item"
            aria-current={active ? "page" : undefined}
            onClick={() => api.selectNav(item)}
          >
            <span className="shell-nav-icon">{meta.icon}</span>
            <span>{meta.label}</span>
            {item === "inbox" ? (
              <span className="shell-nav-count">{inboxCount}</span>
            ) : null}
            {item === "cos" ? (
              <span className="shell-nav-pin">Principal</span>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}

function SidebarFooter({
  state,
  isPrincipal,
}: {
  state: ShellState;
  isPrincipal: boolean;
}) {
  const me = state.me;
  if (!me) return null;
  return (
    <div className="shell-sidebar-footer">
      <Avatar name={me.user.name} picture={me.user.picture} small />
      <div className="shell-sidebar-user">
        <strong>{me.user.name}</strong>
        <span>{isPrincipal ? "Account principal" : "Workspace member"}</span>
      </div>
    </div>
  );
}

export function Sidebar({ state, api }: { state: ShellState; api: ShellApi }) {
  const me = state.me;
  const home = state.home;
  if (!me || !home) return null;
  const capabilities = capabilitiesForWorkspace(me, home);
  const isPrincipal = capabilities.principal;
  return (
    <div className="shell-sidebar-inner">
      <WorkspaceSwitcher
        workspaces={me.workspaces}
        currentId={home.workspace.id}
        currentName={home.workspace.name}
        isPrincipal={isPrincipal}
        onSelect={workspaceId => api.selectWorkspace(workspaceId)}
      />
      {!isPrincipal ? (
        <p className="shell-access-note" role="note">
          Member access — CoS, Library, invites, and resource linking are
          unavailable in this workspace.
        </p>
      ) : null}
      <SidebarNav state={state} api={api} inboxCount={home.inbox.length} />
      <ScrollArea className="shell-sidebar-scroll">
        <ScrollAreaViewport className="shell-sidebar-scroll-viewport">
          <ScrollAreaContent className="shell-sidebar-scroll-content">
            <div className="shell-sidebar-section-head">
              <span>Threads</span>
              <span className="shell-sidebar-section-count">
                {home.threads.length}
              </span>
            </div>
            <ProjectList state={state} api={api} />
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar orientation="vertical" className="shell-scrollbar">
          <ScrollAreaThumb className="shell-scrollbar-thumb" />
        </ScrollAreaScrollbar>
      </ScrollArea>
      <SidebarFooter state={state} isPrincipal={isPrincipal} />
    </div>
  );
}
