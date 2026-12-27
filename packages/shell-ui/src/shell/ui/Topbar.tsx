import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { ChevronRightIcon, ReceiptTextIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { shell } from "../shell";
import { shellBreadcrumbs, type IShellBreadcrumb } from "../engine/breadcrumbs";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const activeThread = (state: ShellState) => {
  if (state.activeNav === "cos") return null;
  const threadId = state.activeThreadId;
  if (!threadId) return null;
  if (state.snapshot?.thread.id === threadId) return state.snapshot.thread;
  return state.home?.threads.find(thread => thread.id === threadId) ?? null;
};

const isSharedThread = (
  state: ShellState,
  thread: NonNullable<ShellState["snapshot"]>["thread"] | null,
) =>
  Boolean(
    thread && state.home && thread.workspaceId !== state.home.workspace.id,
  );

const topbarBadges = (state: ShellState) => {
  const thread = state.snapshot?.thread ?? activeThread(state);
  const labels: string[] = [];
  if (state.home?.role === "member") labels.push("Member");
  if (isSharedThread(state, thread)) labels.push("Shared");
  if (thread?.readOnly) labels.push("Read-only");
  return labels;
};

function TopbarBadges({ state }: { state: ShellState }) {
  return (
    <>
      {topbarBadges(state).map(label => (
        <span key={label} className="shell-topbar-readonly">
          {label}
        </span>
      ))}
    </>
  );
}

function ThreadSettingsCrumb({
  crumb,
  state,
  api,
}: {
  crumb: IShellBreadcrumb;
  state: ShellState;
  api: ShellApi;
}) {
  if (
    crumb.id !== "thread" ||
    state.activeNav !== "thread-settings" ||
    !state.activeThreadId
  ) {
    return null;
  }
  return (
    <button
      type="button"
      className="shell-breadcrumb-link"
      title={crumb.label}
      onClick={() => api.openThread(state.activeThreadId ?? "")}
    >
      {crumb.label}
    </button>
  );
}

function WorkspaceCrumb({
  crumb,
  api,
}: {
  crumb: IShellBreadcrumb;
  api: ShellApi;
}) {
  return (
    <button
      type="button"
      className="shell-breadcrumb-link"
      title={crumb.label}
      onClick={() => api.selectNav("inbox")}
    >
      {crumb.label}
    </button>
  );
}

function CrumbContent({
  crumb,
  state,
  api,
}: {
  crumb: IShellBreadcrumb;
  state: ShellState;
  api: ShellApi;
}) {
  const icon =
    crumb.id === "cos" ? (
      <span className="shell-topbar-cos">
        <SparklesIcon size={14} aria-hidden="true" />
      </span>
    ) : null;
  if (crumb.id === "workspace" && state.activeNav !== "inbox") {
    return (
      <>
        {icon}
        <WorkspaceCrumb crumb={crumb} api={api} />
      </>
    );
  }
  if (
    crumb.id === "thread" &&
    state.activeNav === "thread-settings" &&
    state.activeThreadId
  ) {
    return <ThreadSettingsCrumb crumb={crumb} state={state} api={api} />;
  }
  if (crumb.current) {
    return (
      <span
        className="shell-breadcrumb-current"
        aria-current="page"
        title={crumb.label}
      >
        {icon}
        <span className="shell-breadcrumb-label">{crumb.label}</span>
      </span>
    );
  }
  return (
    <span className="shell-breadcrumb-text" title={crumb.label}>
      {crumb.label}
    </span>
  );
}

function TopbarBreadcrumbs({
  state,
  api,
}: {
  state: ShellState;
  api: ShellApi;
}) {
  const thread = activeThread(state);
  const projectName = thread?.projectId
    ? state.home?.projects.find(project => project.id === thread.projectId)
        ?.name
    : null;
  const crumbs = shellBreadcrumbs({
    workspaceName: state.home?.workspace.name,
    nav: state.activeNav,
    projectName,
    threadTitle: thread?.title,
  });
  return (
    <nav className="shell-topbar-breadcrumbs" aria-label="Breadcrumb">
      <ol className="shell-breadcrumbs">
        {crumbs.map((crumb, index) => (
          <li key={crumb.id} className="shell-breadcrumb">
            {index > 0 ? (
              <ChevronRightIcon
                className="shell-breadcrumb-sep"
                size={13}
                aria-hidden="true"
              />
            ) : null}
            <CrumbContent crumb={crumb} state={state} api={api} />
          </li>
        ))}
      </ol>
      <TopbarBadges state={state} />
    </nav>
  );
}

function ContextToggle({ open, api }: { open: boolean; api: ShellApi }) {
  const button = (
    <Button
      variant="ghost"
      size="icon-sm"
      className="shell-context-toggle"
      data-open={open ? "" : undefined}
      data-shell-context-toggle=""
      aria-label="Toggle thread context"
      aria-controls="shell-context-panel"
      aria-expanded={open}
      onClick={api.toggleContext}
    >
      <ReceiptTextIcon size={15} />
    </Button>
  );
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side="bottom">Thread context</TooltipContent>
    </Tooltip>
  );
}

export function Topbar({ state, api }: { state: ShellState; api: ShellApi }) {
  const showThreadContext =
    state.activeNav === "thread" || state.activeNav === "cos";
  return (
    <header className="shell-topbar">
      <SidebarTrigger
        className="shell-menu-toggle"
        aria-label="Toggle sidebar"
        title="Toggle sidebar"
      />
      <TopbarBreadcrumbs state={state} api={api} />
      {showThreadContext ? (
        <div className="shell-topbar-actions">
          <ContextToggle open={state.contextOpen} api={api} />
        </div>
      ) : null}
    </header>
  );
}
