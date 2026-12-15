import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import { visibleNavItems } from "../../engine/permissions";
import { groupThreads } from "../../engine/threads";
import { Avatar } from "../avatar";
import { InboxIcon, LibraryIcon, SparkIcon } from "../icons";
import { ThreadRow } from "./ThreadRow";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const NAV_META = {
  inbox: { label: "Inbox", icon: InboxIcon },
  cos: { label: "CoS", icon: SparkIcon },
  library: { label: "Library", icon: LibraryIcon },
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
        <section
          className="shell-project-group"
          key={group.project?.id ?? "ungrouped"}
        >
          <h3 className="shell-project-title">
            {group.project ? group.project.name : "Unfiled"}
          </h3>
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
        </section>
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
  return (
    <div className="shell-sidebar-nav">
      {visibleNavItems(me.capabilities).map(item => {
        const meta = NAV_META[item];
        const active = state.activeNav === item;
        return (
          <button
            key={item}
            type="button"
            className="shell-nav-item"
            data-active={active ? "" : undefined}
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
          </button>
        );
      })}
    </div>
  );
}

function SidebarFooter({ state }: { state: ShellState }) {
  const me = state.me;
  if (!me) return null;
  return (
    <div className="shell-sidebar-footer">
      <Avatar name={me.user.name} picture={me.user.picture} small />
      <div className="shell-sidebar-user">
        <strong>{me.user.name}</strong>
        <span>{me.isPrincipal ? "Account principal" : "Teammate"}</span>
      </div>
    </div>
  );
}

export function Sidebar({ state, api }: { state: ShellState; api: ShellApi }) {
  const me = state.me;
  const home = state.home;
  if (!me || !home) return null;
  return (
    <div className="shell-sidebar-inner">
      <WorkspaceSwitcher
        workspaces={me.workspaces}
        currentId={home.workspace.id}
        currentName={home.workspace.name}
        isPrincipal={me.isPrincipal}
        open={state.menu === "workspace"}
        onToggle={() =>
          api.setMenu(state.menu === "workspace" ? null : "workspace")
        }
        onSelect={workspaceId => api.selectWorkspace(workspaceId)}
        onClose={() => api.setMenu(null)}
      />
      <SidebarNav state={state} api={api} inboxCount={home.inbox.length} />
      <div className="shell-sidebar-divider" />
      <div className="shell-sidebar-scroll">
        <div className="shell-sidebar-section-head">
          <span>Threads</span>
          <span className="shell-sidebar-section-count">
            {home.threads.length}
          </span>
        </div>
        <ProjectList state={state} api={api} />
      </div>
      <SidebarFooter state={state} />
    </div>
  );
}

export function threadTitle(
  state: ShellState,
  threads: readonly IThreadSummary[],
) {
  if (state.activeNav === "cos") return "Chief of Staff";
  if (state.activeNav === "library") return "Library";
  if (state.activeNav === "inbox") return "Inbox";
  return (
    threads.find(thread => thread.id === state.activeThreadId)?.title ??
    "Thread"
  );
}
