import * as React from "react";
import { CommandGroup } from "@/components/ui/command";
import type { IProject, IThreadSummary } from "@uikit/shell-api/contracts";
import {
  ActivityIcon,
  ArchiveIcon,
  BellRingIcon,
  Building2Icon,
  FolderIcon,
  FolderOpenIcon,
  InboxIcon,
  LibraryIcon,
  Link2Icon,
  LogOutIcon,
  MailIcon,
  MailCheckIcon,
  MessageSquareIcon,
  MessageSquarePlusIcon,
  MonitorIcon,
  MoonIcon,
  PanelRightIcon,
  PencilIcon,
  PlusIcon,
  SettingsIcon,
  SparklesIcon,
  SunIcon,
  SunMoonIcon,
  UserPlusIcon,
  WrenchIcon,
} from "lucide-react";
import { copyText } from "../../engine/clipboard";
import { canInviteToThreadUi } from "../../engine/permissions";
import { threadPermalink } from "../../engine/routes";
import { inboxUnread, sortInbox } from "../../engine/inbox";
import { acknowledgeInbox, openInboxRow } from "../inbox-actions";
import { useShellTheme } from "../theme";
import {
  openProjectDialog,
  openSessionsDialog,
  togglePerfStats,
} from "../ui-events";
import { useWorkspaceSetup } from "../setup/WorkspaceSetupProvider";
import { PaletteItem } from "./PaletteItem";
import type { IPaletteProps } from "./types";

const activeThreadOf = (state: IPaletteProps["state"]) => {
  if (state.activeNav === "cos") return state.snapshot?.thread ?? null;
  return (
    state.snapshot?.thread ??
    state.home?.threads.find(thread => thread.id === state.activeThreadId) ??
    null
  );
};

const latestThreadForProject = (
  threads: readonly IThreadSummary[],
  projectId: string,
) =>
  threads
    .filter(thread => thread.projectId === projectId)
    .toSorted(
      (left, right) =>
        (right.lastMessageAt ?? right.createdAt) -
        (left.lastMessageAt ?? left.createdAt),
    )[0] ?? null;

export function NavigationGroup(props: IPaletteProps) {
  const { api, capabilities } = props;
  return (
    <CommandGroup heading="Navigation">
      <PaletteItem
        id="nav-inbox"
        label="Go to Inbox"
        keywords="replies unread"
        icon={<InboxIcon size={15} />}
        onSelect={() => props.run(() => api.selectNav("inbox"))}
      />
      {capabilities.cos ? (
        <PaletteItem
          id="nav-cos"
          label="Go to CoS"
          keywords="chief of staff"
          icon={<SparklesIcon size={15} />}
          onSelect={() => props.run(() => api.selectNav("cos"))}
        />
      ) : null}
      {capabilities.library ? (
        <PaletteItem
          id="nav-library"
          label="Go to Library"
          keywords="resources"
          icon={<LibraryIcon size={15} />}
          onSelect={() => props.run(() => api.selectNav("library"))}
        />
      ) : null}
      <PaletteItem
        id="nav-drive"
        label="Go to Drive"
        keywords="assets artifacts files"
        icon={<FolderOpenIcon size={15} />}
        onSelect={() => props.run(() => api.selectNav("drive"))}
      />
    </CommandGroup>
  );
}

function WorkspaceSetupPaletteItem({ props }: { props: IPaletteProps }) {
  const { restore: restoreSetup } = useWorkspaceSetup();
  if (!props.capabilities.principal) return null;
  return (
    <PaletteItem
      id="session-workspace-setup"
      label="Workspace setup"
      keywords="onboarding checklist setup progress"
      icon={<SparklesIcon size={15} />}
      onSelect={() => props.run(() => restoreSetup())}
    />
  );
}

export function SessionGroup(props: IPaletteProps) {
  const { state, api, transport, capabilities, onSignOut } = props;
  const workspaceId = state.home?.workspace.id;
  return (
    <CommandGroup heading="Session">
      <WorkspaceSetupPaletteItem props={props} />
      {capabilities.manageWorkspace ? (
        <PaletteItem
          id="session-settings"
          label="Open account settings"
          keywords="user settings profile workspace team billing"
          icon={<SettingsIcon size={15} />}
          onSelect={() => props.run(() => api.openAccountSettings())}
        />
      ) : null}
      <PaletteItem
        id="session-sessions"
        label="Devices & sessions"
        keywords="security logout devices"
        icon={<WrenchIcon size={15} />}
        onSelect={() =>
          props.run(() => {
            openSessionsDialog();
          })
        }
      />
      {transport.testPush && workspaceId ? (
        <PaletteItem
          id="session-test-push"
          label="Send test notification"
          keywords="push web notification"
          icon={<BellRingIcon size={15} />}
          onSelect={() =>
            props.run(async () => {
              await transport.testPush?.(workspaceId);
            })
          }
        />
      ) : null}
      <PaletteItem
        id="session-sign-out"
        label="Sign out / switch user"
        keywords="logout account user"
        icon={<LogOutIcon size={15} />}
        onSelect={() => props.run(onSignOut)}
      />
    </CommandGroup>
  );
}

export function AppearanceGroup(props: IPaletteProps) {
  const { preference, setPreference } = useShellTheme();
  return (
    <CommandGroup heading="Appearance">
      <PaletteItem
        id="theme-light"
        label="Use light theme"
        icon={<SunIcon size={15} />}
        selected={preference === "light"}
        onSelect={() => props.run(() => setPreference("light"))}
      />
      <PaletteItem
        id="theme-dark"
        label="Use dark theme"
        icon={<MoonIcon size={15} />}
        selected={preference === "dark"}
        onSelect={() => props.run(() => setPreference("dark"))}
      />
      <PaletteItem
        id="theme-system"
        label="Match system theme"
        icon={<SunMoonIcon size={15} />}
        selected={preference === "system"}
        onSelect={() => props.run(() => setPreference("system"))}
      />
      <PaletteItem
        id="appearance-fps"
        label="Toggle FPS counter"
        keywords="performance frame rate stats ms monitor hud"
        icon={<ActivityIcon size={15} />}
        onSelect={() =>
          props.run(() => {
            togglePerfStats();
          })
        }
      />
    </CommandGroup>
  );
}

export function AccountsGroup(props: IPaletteProps) {
  const { state, api } = props;
  const me = state.me;
  if (!me) return null;
  return (
    <CommandGroup heading="Accounts">
      {me.workspaces.map(account => (
        <PaletteItem
          key={account.id}
          id={`account-${account.id}`}
          label={`Switch to account: ${account.name}`}
          keywords={`${account.role} ${account.slug}`}
          icon={<Building2Icon size={15} />}
          selected={account.id === state.home?.workspace.id}
          onSelect={() => props.run(() => api.selectAccount(account.id))}
        />
      ))}
      {me.isPrincipal ? (
        <PaletteItem
          id="account-new"
          label="New account"
          keywords="create workspace account"
          icon={<PlusIcon size={15} />}
          onSelect={() => props.run(() => api.openNewAccount())}
        />
      ) : null}
    </CommandGroup>
  );
}

function CurrentThreadActions({
  props,
  thread,
}: {
  props: IPaletteProps;
  thread: NonNullable<ReturnType<typeof activeThreadOf>>;
}) {
  const { state, api, capabilities } = props;
  return (
    <>
      {state.activeNav === "thread" || state.activeNav === "cos" ? (
        <PaletteItem
          id="thread-context"
          label="Toggle thread context"
          keywords="participants assets schedules"
          icon={<PanelRightIcon size={15} />}
          onSelect={() => props.run(() => api.toggleContext())}
        />
      ) : null}
      <PaletteItem
        id="thread-settings"
        label="Open thread settings"
        keywords="rename thread details participants workspaces assets"
        icon={<SettingsIcon size={15} />}
        onSelect={() => props.run(() => api.openThreadSettings(thread.id))}
      />
      <PaletteItem
        id="thread-studio"
        label="Toggle Studio"
        keywords="artifacts preview comments"
        icon={<MonitorIcon size={15} />}
        onSelect={() => props.run(() => api.toggleStudio())}
      />
      {canInviteToThreadUi(thread, capabilities) ? (
        <PaletteItem
          id="thread-invite"
          label="Invite people to this thread"
          keywords="share members add"
          icon={<UserPlusIcon size={15} />}
          onSelect={() => props.run(() => api.openInvite())}
        />
      ) : null}
    </>
  );
}

export function CurrentThreadGroup(props: IPaletteProps) {
  const { state } = props;
  const thread = activeThreadOf(state);
  if (!thread) return null;
  return (
    <CommandGroup heading="Current thread">
      <PaletteItem
        id="thread-copy-link"
        label="Copy current thread link"
        icon={<Link2Icon size={15} />}
        onSelect={() =>
          props.run(async () => {
            const url = threadPermalink(
              globalThis.location?.origin ?? "",
              thread.workspaceId,
              thread.id,
            );
            const ok = await copyText(url);
            if (!ok) throw new Error("Could not copy thread link");
          })
        }
      />
      <CurrentThreadActions props={props} thread={thread} />
    </CommandGroup>
  );
}

function ProjectPaletteItems({
  props,
  project,
  latest,
}: {
  props: IPaletteProps;
  project: IProject;
  latest: IThreadSummary | null;
}) {
  const principal = props.capabilities.principal;
  return (
    <>
      {latest ? (
        <PaletteItem
          id={`project-open-${project.id}`}
          label={`Open project: ${project.name}`}
          hint={latest.title}
          keywords={`${project.name} ${latest.title} latest thread`}
          icon={<FolderIcon size={15} />}
          onSelect={() => props.run(() => props.api.openThread(latest.id))}
        />
      ) : null}
      {principal ? (
        <PaletteItem
          id={`project-edit-${project.id}`}
          label={`Edit project: ${project.name}`}
          keywords={`${project.name} rename project appearance`}
          icon={<PencilIcon size={15} />}
          onSelect={() =>
            props.run(() => openProjectDialog({ kind: "edit", project }))
          }
        />
      ) : null}
      {principal ? (
        <PaletteItem
          id={`project-archive-${project.id}`}
          label={`Archive project: ${project.name}`}
          keywords={`${project.name} archive remove project`}
          icon={<ArchiveIcon size={15} />}
          onSelect={() =>
            props.run(() => openProjectDialog({ kind: "archive", project }))
          }
        />
      ) : null}
    </>
  );
}

export function ProjectsGroup(props: IPaletteProps) {
  const { state, capabilities } = props;
  const home = state.home;
  if (!home) return null;
  return (
    <CommandGroup heading="Projects">
      {capabilities.principal ? (
        <PaletteItem
          id="project-new"
          label="New project"
          keywords="create folder group"
          icon={<PlusIcon size={15} />}
          onSelect={() => props.run(() => openProjectDialog({ kind: "new" }))}
        />
      ) : null}
      {home.projects.map(project => (
        <ProjectPaletteItems
          key={project.id}
          props={props}
          project={project}
          latest={latestThreadForProject(home.threads, project.id)}
        />
      ))}
    </CommandGroup>
  );
}

export function InboxGroup(props: IPaletteProps) {
  const { state, transport, api } = props;
  const home = state.home;
  if (!home) return null;
  const unread = sortInbox(home.inbox).filter(row => inboxUnread(home, row));
  if (unread.length === 0) return null;
  return (
    <CommandGroup heading="Inbox">
      <PaletteItem
        id="inbox-mark-all-read"
        label={`Mark all inbox as read (${unread.length})`}
        keywords="inbox unread clear notifications"
        icon={<MailCheckIcon size={15} />}
        onSelect={() =>
          props.run(() => {
            for (const row of unread) {
              acknowledgeInbox(api, transport, row.threadId, row.lastMessageAt);
            }
          })
        }
      />
      {unread.map(row => (
        <PaletteItem
          key={row.threadId}
          id={`inbox-${row.threadId}`}
          label={`Open unread thread: ${row.threadTitle}`}
          hint={row.lastSummary}
          keywords={`${row.lastAuthorName ?? ""} ${row.lastSummary}`}
          icon={<MailIcon size={15} />}
          onSelect={() =>
            props.run(() => openInboxRow(api, transport, home, row))
          }
        />
      ))}
    </CommandGroup>
  );
}

export function ThreadsGroup(props: IPaletteProps) {
  const { state, api, capabilities } = props;
  const home = state.home;
  if (!home) return null;
  const threads = home.threads.toSorted(
    (left, right) =>
      (right.lastMessageAt ?? right.createdAt) -
      (left.lastMessageAt ?? left.createdAt),
  );
  const projectNames = new Map(
    home.projects.map(project => [project.id, project.name]),
  );
  return (
    <CommandGroup heading="Threads">
      {capabilities.createThread ? (
        <PaletteItem
          id="new-thread"
          label="New thread"
          keywords="create start chat"
          icon={<MessageSquarePlusIcon size={15} />}
          onSelect={() => props.run(() => api.openNewThread())}
        />
      ) : null}
      {threads.map(thread => {
        const projectName = thread.projectId
          ? projectNames.get(thread.projectId)
          : null;
        return (
          <PaletteItem
            key={thread.id}
            id={`thread-${thread.id}`}
            label={`Open thread: ${thread.title}`}
            hint={projectName ?? "Unfiled"}
            keywords={`${thread.title} ${projectName ?? ""} ${thread.lastSummary ?? ""}`}
            icon={<MessageSquareIcon size={15} />}
            selected={
              state.activeNav === "thread" && state.activeThreadId === thread.id
            }
            onSelect={() => props.run(() => api.openThread(thread.id))}
          />
        );
      })}
    </CommandGroup>
  );
}
